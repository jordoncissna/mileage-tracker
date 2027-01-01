// Made-up journeys through DriveDetector. Runs on a Mac with:
//   swiftc ios/DriveTest/DriveDetector.swift ios/Checks/main.swift -o /tmp/c && /tmp/c
import Foundation

var failed = 0, passed = 0
func check(_ name: String, _ ok: Bool, _ note: String = "") {
    if ok { passed += 1 } else { failed += 1; print("FAIL:", name, note) }
}

struct Sim {
    var d = DriveDetector()
    var t = Date(timeIntervalSince1970: 1_800_000_000)
    var x = 0.0                 // metres travelled north
    var started = 0, rejected = 0, short = 0
    var drives: [Drive] = []
    var rng = SystemRandomNumberGenerator()

    mutating func take(_ o: DriveDetector.Outcome) {
        switch o {
        case .started: started += 1
        case .notADrive: rejected += 1
        case .tooShort: short += 1
        case .ended(let v): drives.append(v)
        case .nothing: break
        }
    }
    mutating func go(_ seconds: Int, _ speed: Double, auto: Bool = false, jitter: Double = 4,
                     accuracy: Double = 8, knowsSpeed: Bool = true) {
        for _ in 0..<seconds {
            t += 1; x += speed
            let n = Double.random(in: -jitter...jitter, using: &rng), e = Double.random(in: -jitter...jitter, using: &rng)
            let lat = 41.0 + (x + n) / 111_194.9, lon = -112.0 + e / 84_000
            take(d.add(Fix(t: t, lat: lat, lon: lon, speed: knowsSpeed ? speed : -1, accuracy: accuracy), automotive: auto))
        }
    }
    mutating func wake() { d.wake(at: t) }
}
func close(_ a: Double, _ b: Double, _ pct: Double) -> Bool { abs(a - b) <= b * pct / 100 }

do { // ten kilometres with a two-minute light in the middle
    var s = Sim(); s.wake(); s.go(333, 15); s.go(120, 0); s.go(333, 15); s.go(310, 0)
    check("a drive with a long light is one drive", s.started == 1 && s.drives.count == 1, "\(s.started)/\(s.drives.count)")
    check("its distance is right within 5%", s.drives.first.map { close($0.meters, 9_990, 5) } ?? false, "\(s.drives.first?.meters ?? -1)")
    check("it ends when the car stopped, not when we noticed", s.drives.first.map { s.t.timeIntervalSince($0.end) >= 295 } ?? false)
    check("and then goes quiet", s.d.state == .idle)
}
do { // walking and running
    var s = Sim(); s.wake(); s.go(200, 1.4); check("a walk is not a drive", s.started == 0 && s.rejected == 1)
    s = Sim(); s.wake(); s.go(200, 3.6); check("a run is not a drive", s.started == 0 && s.rejected == 1)
    s = Sim(); s.wake(); s.go(200, 0); check("a phone on a desk is not a drive", s.started == 0 && s.rejected == 1)
}
do { // crawling out of a car park, iOS says automotive
    var s = Sim(); s.wake(); s.go(20, 4, auto: true); check("slow traffic counts when iOS says automotive", s.started == 1)
}
do { // parked for an hour adds nothing
    var s = Sim(); s.wake(); s.go(300, 15); s.go(299, 0, jitter: 12)
    let before = s.d.metersSoFar
    check("GPS wander while stopped adds no miles", close(before, 4_500, 6), "\(before)")
}
do { // two errands
    var s = Sim(); s.wake(); s.go(200, 15); s.go(400, 0); s.wake(); s.go(200, 15); s.go(400, 0)
    check("two stops make two drives", s.drives.count == 2, "\(s.drives.count)")
}
do { // woken 800 m after leaving the last parking spot
    var s = Sim(); s.wake(); s.go(200, 15); s.go(400, 0)
    s.x += 800; s.t += 90; s.wake(); s.go(200, 15); s.go(400, 0)
    check("road driven before waking is added back", s.drives.count == 2 && close(s.drives[1].missedMeters, 815, 5), "\(s.drives.last?.missedMeters ?? -1)")
}
do { // tunnel: 60 s with nothing
    var s = Sim(); s.wake(); s.go(200, 20); s.t += 60; s.x += 1_200; s.go(200, 20); s.go(400, 0)
    check("a tunnel is bridged", s.drives.count == 1 && close(s.drives[0].meters, 9_200, 5), "\(s.drives.first?.meters ?? -1)")
}
do { // app killed mid-drive, woken an hour later
    var s = Sim(); s.wake(); s.go(200, 15); s.t += 3_600; s.x += 20_000; s.go(1, 15)
    check("a long hole ends the drive at its last known point", s.drives.count == 1 && close(s.drives[0].meters, 3_000, 6), "\(s.drives.first?.meters ?? -1)")
}
do { // no speed, and hopeless accuracy
    var s = Sim(); s.wake(); s.go(200, 15, jitter: 1, knowsSpeed: false); check("speed is worked out when the phone doesn't give it", s.started == 1)
    s = Sim(); s.wake(); s.go(200, 15, accuracy: 500); check("useless readings never start a drive", s.started == 0 && s.rejected == 1)
}
do { // parked, then indoors with no speed readings at all
    var s = Sim(); s.wake(); s.go(200, 15); s.go(400, 0, jitter: 12, accuracy: 30, knowsSpeed: false)
    check("a drive still ends when speed readings stop", s.drives.count == 1 && close(s.drives[0].meters, 3_000, 5), "\(s.drives.first?.meters ?? -1)")
}
do { // parked, then a brisk walk to the door and around a shop
    var s = Sim(); s.wake(); s.go(200, 15); s.go(310, 1.7)
    check("walking away from the car adds no miles", s.drives.count == 1 && close(s.drives[0].meters, 3_000, 5), "\(s.drives.first?.meters ?? -1)")
}
do { // stop and go at 4 mph for three minutes in the middle
    var s = Sim(); s.wake(); s.go(200, 15); s.go(180, 1.8); s.go(200, 15); s.go(310, 0)
    check("creeping traffic is counted", s.drives.count == 1 && close(s.drives[0].meters, 6_324, 4), "\(s.drives.first?.meters ?? -1)")
}
do { // moving the car across the street
    var s = Sim(); s.wake(); s.go(25, 8); s.go(400, 0); check("re-parking is not a trip", s.drives.isEmpty && s.short == 1)
}
do { // saved and reloaded mid-drive, as happens when iOS restarts the app
    var s = Sim(); s.wake(); s.go(200, 15)
    s.d = try! JSONDecoder().decode(DriveDetector.self, from: JSONEncoder().encode(s.d))
    s.go(200, 15); s.go(400, 0)
    check("a restart mid-drive keeps the miles", s.drives.count == 1 && close(s.drives[0].meters, 6_000, 5), "\(s.drives.first?.meters ?? -1)")
}
print("drive checks: \(passed) passed, \(failed) failed")
exit(failed == 0 ? 0 : 1)
