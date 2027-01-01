import Foundation

/// One GPS reading, stripped of CoreLocation so the rules below can be checked
/// without a phone or a car (see ios/Checks/main.swift).
struct Fix: Codable {
    var t: Date
    var lat: Double
    var lon: Double
    var speed: Double      // metres per second; negative means unknown
    var accuracy: Double   // metres
}

struct Place: Codable { var lat: Double; var lon: Double }

struct Drive: Codable, Identifiable {
    var id = UUID()
    var start: Date
    var end: Date
    var from: Place
    var to: Place
    var meters: Double
    /// Straight-line distance from where the car was last parked to where the
    /// phone woke up. Road already driven before detection, so it is counted,
    /// but shown separately because it is an estimate.
    var missedMeters: Double = 0
    var fromName: String?
    var toName: String?
    var business: Bool?
    var odometer: Double?
    var miles: Double { (meters + missedMeters) / 1609.344 }
}

func metersBetween(_ a: Place, _ b: Place) -> Double {
    let r = 6_371_000.0, k = Double.pi / 180
    let dLat = (b.lat - a.lat) * k, dLon = (b.lon - a.lon) * k
    let h = pow(sin(dLat / 2), 2) + cos(a.lat * k) * cos(b.lat * k) * pow(sin(dLon / 2), 2)
    return 2 * r * asin(min(1, sqrt(h)))
}

/// Decides when a drive starts and ends. iOS wakes the app when the phone has
/// moved; this works out whether that movement is a car.
struct DriveDetector: Codable {
    enum State: String, Codable { case idle, checking, driving }
    enum Outcome { case nothing, started, notADrive, tooShort, ended(Drive) }

    // The dials. Change these, not the logic.
    static let drivingSpeed = 6.7        // 15 mph: faster than running
    static let automotiveSpeed = 3.5     // 8 mph is enough if iOS also says "automotive"
    static let movingSpeed = 2.2         // 5 mph: faster than walking in from the car
    static let checkFor: TimeInterval = 180
    static let parkedAfter: TimeInterval = 300   // long lights and traffic are shorter
    static let lostAfter: TimeInterval = 900     // no GPS at all for this long ends it
    static let worstAccuracy = 65.0
    static let shortestDrive = 480.0             // 0.3 mile
    static let furthestMissed = 5_000.0

    private(set) var state = State.idle
    private(set) var parked: Place?
    private var since = Date.distantPast
    private var fastCount = 0
    private var startedAt = Date.distantPast
    private var origin: Place?
    private var last: Fix?
    private var lastMoving: Fix?
    private var meters = 0.0
    private var missed = 0.0

    var metersSoFar: Double { meters + missed }
    var lastFixAt: Date? { last?.t }

    mutating func wake(at now: Date) {
        guard state == .idle else { return }
        let home = parked
        self = DriveDetector()
        parked = home
        state = .checking
        since = now
    }

    mutating func add(_ f: Fix, automotive: Bool) -> Outcome {
        guard state != .idle else { return .nothing }
        // CoreLocation hands over its cached reading first; ignore stale ones.
        if f.t < since.addingTimeInterval(-15) { return .nothing }
        if let l = last, f.t <= l.t { return .nothing }
        if f.accuracy < 0 || f.accuracy > Self.worstAccuracy { return tick(f.t) }

        // A long hole means the app was killed or had no signal for too long.
        if state == .driving, let l = last, f.t.timeIntervalSince(l.t) > Self.lostAfter { return finish() }

        let here = Place(lat: f.lat, lon: f.lon)
        if let l = last, metersBetween(Place(lat: l.lat, lon: l.lon), here) / f.t.timeIntervalSince(l.t) > 60 {
            return .nothing   // 134 mph: a GPS jump, not a car
        }
        // Distance is always measured from the last point we were really moving.
        // Standing still, GPS wanders; this way none of that wandering counts,
        // while creeping traffic and tunnels are picked up when the car moves on.
        var speed = f.speed, moving = f.speed >= Self.movingSpeed, moved = 0.0
        if let m = lastMoving {
            moved = metersBetween(Place(lat: m.lat, lon: m.lon), here)
            let gap = last.map { f.t.timeIntervalSince($0.t) > 20 } ?? false
            if gap && moved > max(150, 2 * f.accuracy) { moving = true }
            // Indoors the phone often stops reporting speed. Then only a clear
            // change of place counts, or a parked drive would never end.
            if f.speed < 0 && moved > max(30, 2 * f.accuracy) {
                moving = true
                speed = moved / f.t.timeIntervalSince(m.t)
            }
        }
        if origin == nil { origin = here; startedAt = f.t }
        last = f
        if moving || lastMoving == nil { meters += moved; lastMoving = f }

        if state == .checking {
            let fast = speed >= Self.drivingSpeed || (automotive && speed >= Self.automotiveSpeed)
            if fast { fastCount += 1 } else if speed >= 0 { fastCount = 0 }   // unknown is not slow
            if fastCount >= 3 {
                state = .driving
                if let p = parked, let o = origin {
                    let d = metersBetween(p, o)
                    if d > 50 && d <= Self.furthestMissed { missed = d; origin = p }
                }
                return .started
            }
        }
        return tick(f.t)
    }

    /// Time passing with no usable reading still has to end things.
    mutating func tick(_ now: Date) -> Outcome {
        switch state {
        case .idle:
            return .nothing
        case .checking:
            guard now.timeIntervalSince(since) >= Self.checkFor else { return .nothing }
            state = .idle
            return .notADrive
        case .driving:
            if let l = last, now.timeIntervalSince(l.t) > Self.lostAfter { return finish() }
            // Parked needs readings that say "not moving", not just silence.
            guard let m = lastMoving, let l = last, l.t.timeIntervalSince(m.t) >= Self.parkedAfter else { return .nothing }
            return finish()
        }
    }

    private mutating func finish() -> Outcome {
        defer { state = .idle }
        guard let o = origin, let m = lastMoving else { return .tooShort }
        let end = Place(lat: m.lat, lon: m.lon)
        parked = end
        let total = meters + missed
        guard total >= Self.shortestDrive else { return .tooShort }
        return .ended(Drive(start: startedAt, end: m.t, from: o, to: end, meters: meters, missedMeters: missed))
    }
}
