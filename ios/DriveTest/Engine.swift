import Combine
import CoreLocation
import CoreMotion
import UIKit
import UserNotifications

struct LogLine: Codable, Identifiable { var id = UUID(); var t: Date; var text: String }

/// Listens to iOS, feeds DriveDetector, and writes down everything that happens.
/// The log is the point of this app: it shows whether iOS really wakes us.
final class Engine: NSObject, ObservableObject, CLLocationManagerDelegate, UNUserNotificationCenterDelegate {
    static let shared = Engine()

    @Published private(set) var drives: [Drive] = []
    @Published private(set) var log: [LogLine] = []
    @Published private(set) var state = DriveDetector.State.idle
    @Published private(set) var liveMiles = 0.0
    @Published private(set) var auth = CLAuthorizationStatus.notDetermined
    @Published private(set) var precise = true

    private let gps = CLLocationManager()
    private let motion = CMMotionActivityManager()
    private var detector = DriveDetector()
    private var gpsOn = false
    private var automotive = false
    private var lastSaved = Date.distantPast
    private var timer: Timer?
    private var startedListening = false

    private static let folder = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
    private func read<T: Decodable>(_ name: String, _ type: T.Type) -> T? {
        guard let data = try? Data(contentsOf: Self.folder.appendingPathComponent(name)) else { return nil }
        return try? JSONDecoder().decode(type, from: data)
    }
    private func write<T: Encodable>(_ value: T, _ name: String) {
        // Readable after the first unlock, so a wake with the phone locked works.
        try? JSONEncoder().encode(value).write(to: Self.folder.appendingPathComponent(name),
                                              options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
    }

    // MARK: Starting up

    func launch(wokenByLocation: Bool) {
        drives = read("drives.json", [Drive].self) ?? []
        log = read("log.json", [LogLine].self) ?? []
        detector = read("detector.json", DriveDetector.self) ?? DriveDetector()
        noteWhoOpenedIt(wokenByLocation)

        gps.delegate = self
        gps.desiredAccuracy = kCLLocationAccuracyBest
        gps.distanceFilter = kCLDistanceFilterNone
        gps.activityType = .automotiveNavigation
        gps.pausesLocationUpdatesAutomatically = false
        UNUserNotificationCenter.current().delegate = self
        let yes = UNNotificationAction(identifier: "business", title: "Business")
        let no = UNNotificationAction(identifier: "personal", title: "Personal")
        UNUserNotificationCenter.current().setNotificationCategories([
            UNNotificationCategory(identifier: "drive", actions: [yes, no], intentIdentifiers: [])])
        listen()
        if detector.state != .idle { note("Picking up where it left off"); gpsStart() }
        publish()
    }

    /// The one fact this test exists to record. At launch iOS says "background"
    /// even when a person tapped the icon, so wait and see if a screen appears.
    private func noteWhoOpenedIt(_ wokenByLocation: Bool) {
        if wokenByLocation { note("iOS STARTED THE APP BY ITSELF"); return }
        var settled = false
        var watcher: NSObjectProtocol?
        let settle: (String) -> Void = { [weak self] text in
            guard !settled else { return }
            settled = true
            if let w = watcher { NotificationCenter.default.removeObserver(w) }
            self?.note(text)
        }
        watcher = NotificationCenter.default.addObserver(forName: UIApplication.didBecomeActiveNotification,
                                                         object: nil, queue: .main) { _ in settle("App opened by you") }
        DispatchQueue.main.asyncAfter(deadline: .now() + 5) { settle("iOS STARTED THE APP BY ITSELF") }
    }

    func askPermission() {
        UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound]) { _, _ in }
        // iOS only offers "Always" after "While Using" has been given.
        if gps.authorizationStatus == .notDetermined { gps.requestWhenInUseAuthorization() }
        else { gps.requestAlwaysAuthorization() }
    }

    func locationManagerDidChangeAuthorization(_ m: CLLocationManager) {
        let was = auth
        auth = m.authorizationStatus
        precise = m.accuracyAuthorization == .fullAccuracy
        if was != auth { note("Location permission: \(Self.name(auth))\(precise ? "" : ", approximate only")") }
        if auth == .authorizedWhenInUse && was == .notDetermined { m.requestAlwaysAuthorization() }
        listen()
    }

    static func name(_ a: CLAuthorizationStatus) -> String {
        switch a {
        case .authorizedAlways: return "Always"
        case .authorizedWhenInUse: return "While Using"
        case .denied: return "Denied"
        case .restricted: return "Restricted"
        default: return "Not asked yet"
        }
    }

    /// The cheap, always-on part. Three separate alarms, because any one of them
    /// can be late: moved about 500 m, left a visited place, left the parked car.
    private func listen() {
        guard gps.authorizationStatus == .authorizedAlways else { return }
        gps.allowsBackgroundLocationUpdates = true
        gps.startMonitoringSignificantLocationChanges()
        gps.startMonitoringVisits()
        if let p = detector.parked { fence(p) }
        if CMMotionActivityManager.isActivityAvailable() {
            motion.startActivityUpdates(to: .main) { [weak self] a in
                guard let self, let a else { return }
                self.automotive = a.automotive && a.confidence != .low
                if self.automotive && self.detector.state == .idle { self.wake("motion sensor says driving") }
            }
        }
        if !startedListening { startedListening = true; note("Watching for drives") }
    }

    private func fence(_ p: Place) {
        let r = CLCircularRegion(center: .init(latitude: p.lat, longitude: p.lon), radius: 150, identifier: "parked")
        r.notifyOnEntry = false
        gps.startMonitoring(for: r)   // same identifier replaces the old one
    }

    // MARK: Alarms

    func locationManager(_ m: CLLocationManager, didExitRegion region: CLRegion) { wake("left the parking spot") }
    func locationManager(_ m: CLLocationManager, didVisit v: CLVisit) {
        if v.departureDate != .distantFuture { wake("left a place") }
    }

    private func wake(_ why: String) {
        guard detector.state == .idle, gps.authorizationStatus == .authorizedAlways else { return }
        note("Woke up: \(why). Checking if it's a drive")
        detector.wake(at: Date())
        gpsStart()
        publish()
    }

    func locationManager(_ m: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
        if !gpsOn { wake("phone moved") }
        for l in locations {
            handle(detector.add(Fix(t: l.timestamp, lat: l.coordinate.latitude, lon: l.coordinate.longitude,
                                    speed: l.speed, accuracy: l.horizontalAccuracy), automotive: automotive))
        }
        if Date().timeIntervalSince(lastSaved) > 15 { saveDetector() }
        publish()
    }

    func locationManager(_ m: CLLocationManager, didFailWithError error: Error) {
        note("GPS error: \(error.localizedDescription)")
    }
    func locationManager(_ m: CLLocationManager, monitoringDidFailFor region: CLRegion?, withError error: Error) {
        note("Could not watch the parking spot: \(error.localizedDescription)")
    }

    private func gpsStart() {
        gpsOn = true
        gps.startUpdatingLocation()
        timer?.invalidate()
        timer = Timer.scheduledTimer(withTimeInterval: 20, repeats: true) { [weak self] _ in
            guard let self else { return }
            self.handle(self.detector.tick(Date()))
        }
    }

    private func gpsStop() {
        gpsOn = false
        gps.stopUpdatingLocation()
        timer?.invalidate(); timer = nil
        saveDetector()
        if let p = detector.parked { fence(p) }
        publish()
    }

    private func handle(_ o: DriveDetector.Outcome) {
        switch o {
        case .nothing: return
        case .started: note("DRIVE STARTED"); saveDetector()
        case .notADrive: note("Not a drive. Back to sleep"); gpsStop()
        case .tooShort: note("Too short to count. Back to sleep"); gpsStop()
        case .ended(let d):
            note(String(format: "DRIVE ENDED: %.1f mi", d.miles))
            drives.insert(d, at: 0); saveDrives(); gpsStop()
            nameThenNotify(d)
        }
    }

    // MARK: After a drive

    private func nameThenNotify(_ d: Drive) {
        // Without this iOS may suspend us before the place names come back.
        var task = UIBackgroundTaskIdentifier.invalid
        let done = { if task != .invalid { UIApplication.shared.endBackgroundTask(task); task = .invalid } }
        task = UIApplication.shared.beginBackgroundTask(expirationHandler: done)
        let coder = CLGeocoder()
        // One at a time: CLGeocoder refuses overlapping requests.
        coder.reverseGeocodeLocation(CLLocation(latitude: d.from.lat, longitude: d.from.lon)) { [weak self] a, _ in
            coder.reverseGeocodeLocation(CLLocation(latitude: d.to.lat, longitude: d.to.lon)) { b, _ in
                DispatchQueue.main.async {
                    self?.update(d.id) { $0.fromName = a?.first?.name; $0.toName = b?.first?.name }
                    self?.notify(d, to: b?.first?.name)
                    done()
                }
            }
        }
    }

    private func notify(_ d: Drive, to: String?) {
        let c = UNMutableNotificationContent()
        c.title = String(format: "You drove %.1f miles", d.miles)
        c.body = (to.map { "To \($0). " } ?? "") + "Business or personal? Press and hold to answer."
        c.sound = .default
        c.categoryIdentifier = "drive"
        c.userInfo = ["id": d.id.uuidString]
        UNUserNotificationCenter.current().add(.init(identifier: d.id.uuidString, content: c, trigger: nil))
    }

    func userNotificationCenter(_ c: UNUserNotificationCenter, didReceive r: UNNotificationResponse,
                                withCompletionHandler done: @escaping () -> Void) {
        if let s = r.notification.request.content.userInfo["id"] as? String, let id = UUID(uuidString: s),
           ["business", "personal"].contains(r.actionIdentifier) {
            update(id) { $0.business = r.actionIdentifier == "business" }
            note("You answered: \(r.actionIdentifier)")
        }
        done()
    }
    func userNotificationCenter(_ c: UNUserNotificationCenter, willPresent n: UNNotification,
                                withCompletionHandler done: @escaping (UNNotificationPresentationOptions) -> Void) {
        done([.banner, .sound])
    }

    // MARK: Screen and storage

    func update(_ id: UUID, _ change: (inout Drive) -> Void) {
        guard let i = drives.firstIndex(where: { $0.id == id }) else { return }
        change(&drives[i]); saveDrives()
    }
    func reportMissed() { note("*** YOU REPORTED A MISSED DRIVE ***") }

    func note(_ text: String) {
        log.insert(LogLine(t: Date(), text: text), at: 0)
        if log.count > 2_000 { log.removeLast(log.count - 2_000) }
        write(log, "log.json")
    }
    private func saveDrives() { write(drives, "drives.json") }
    private func saveDetector() { lastSaved = Date(); write(detector, "detector.json") }
    private func publish() {
        if state != detector.state { state = detector.state }
        liveMiles = detector.state == .driving ? detector.metersSoFar / 1609.344 : 0
    }

    /// No coordinates or addresses, so this is safe to send to someone.
    var report: String {
        let f = DateFormatter(); f.dateFormat = "MMM d, h:mm:ss a"
        let dev = UIDevice.current
        return "Drive test, iOS \(dev.systemVersion)\n\nDRIVES\n"
            + drives.map { String(format: "%@ to %@: %.1f mi (%.1f estimated)%@", f.string(from: $0.start), f.string(from: $0.end), $0.miles,
                                  $0.missedMeters / 1609.344, $0.odometer.map { String(format: ", odometer %.1f", $0) } ?? "") }.joined(separator: "\n")
            + "\n\nLOG\n" + log.map { "\(f.string(from: $0.t))  \($0.text)" }.joined(separator: "\n")
    }
}
