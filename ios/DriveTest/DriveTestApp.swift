import CoreLocation
import SwiftUI

final class AppDelegate: NSObject, UIApplicationDelegate {
    func application(_ app: UIApplication,
                     didFinishLaunchingWithOptions options: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        // Must happen here, not in a view: when iOS wakes the app there is no screen.
        Engine.shared.launch(wokenByLocation: options?[.location] != nil, inBackground: app.applicationState == .background)
        return true
    }
}

@main
struct DriveTestApp: App {
    @UIApplicationDelegateAdaptor(AppDelegate.self) private var delegate
    var body: some Scene { WindowGroup { HomeView().environmentObject(Engine.shared) } }
}

extension Color { static let sign = Color(red: 0, green: 0.412, blue: 0.31) }

struct HomeView: View {
    @EnvironmentObject var engine: Engine

    var body: some View {
        NavigationStack {
            List {
                Section { status }
                Section {
                    if engine.drives.isEmpty { Text("None yet. Put the phone in your pocket and drive.").foregroundStyle(.secondary) }
                    ForEach(engine.drives) { DriveRow(drive: $0) }
                } header: { Text("Drives it caught") }
                Section {
                    Button("It missed a drive") { engine.reportMissed() }
                    NavigationLink("What happened, step by step") { LogView() }
                    ShareLink("Send the results", item: engine.report)
                } footer: { Text("Results contain times and distances, never places.") }
            }
            .navigationTitle("Drive test")
        }
    }

    @ViewBuilder private var status: some View {
        if engine.auth == .authorizedAlways && engine.precise {
            VStack(alignment: .leading, spacing: 4) {
                Text(title).font(.title2.bold())
                Text(detail).font(.subheadline)
            }
            .foregroundStyle(.white).padding(.vertical, 8).listRowBackground(Color.sign)
        } else {
            VStack(alignment: .leading, spacing: 10) {
                Text("It can't see drives yet").font(.title3.bold())
                Text("Location must be set to Always, with Precise Location on. Otherwise iOS won't wake the app when you drive off.")
                    .font(.subheadline)
                if engine.auth == .notDetermined {
                    Button("Allow location") { engine.askPermission() }.buttonStyle(.borderedProminent).tint(.sign)
                } else {
                    Button("Open Settings") {
                        if let u = URL(string: UIApplication.openSettingsURLString) { UIApplication.shared.open(u) }
                    }.buttonStyle(.borderedProminent).tint(.sign)
                }
            }.padding(.vertical, 6)
        }
    }
    private var title: String {
        switch engine.state {
        case .idle: return "Watching"
        case .checking: return "Is this a drive?"
        case .driving: return String(format: "Driving, %.1f mi", engine.liveMiles)
        }
    }
    private var detail: String {
        engine.state == .driving ? "It saves itself about 5 minutes after you park." : "Lock the phone and forget about it. Don't swipe the app closed."
    }
}

struct DriveRow: View {
    @EnvironmentObject var engine: Engine
    let drive: Drive
    @State private var odometer = ""

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack(alignment: .firstTextBaseline) {
                Text(String(format: "%.1f mi", drive.miles)).font(.title3.bold().monospacedDigit())
                Spacer()
                Text(drive.start, format: .dateTime.month().day().hour().minute()).font(.subheadline).foregroundStyle(.secondary)
            }
            Text("\(drive.fromName ?? "Start") to \(drive.toName ?? "End")").font(.subheadline)
            if drive.missedMeters > 0 {
                Text(String(format: "Includes %.1f mi estimated before it woke up", drive.missedMeters / 1609.344))
                    .font(.footnote).foregroundStyle(.secondary)
            }
            Picker("Type", selection: Binding(get: { drive.business }, set: { v in engine.update(drive.id) { $0.business = v } })) {
                Text("Business").tag(Bool?.some(true)); Text("Personal").tag(Bool?.some(false))
            }.pickerStyle(.segmented)
            HStack {
                Text("Your car's trip meter").font(.subheadline)
                TextField("miles", text: $odometer).keyboardType(.decimalPad).multilineTextAlignment(.trailing)
                    .onChange(of: odometer) { v in
                        let n = Double(v.replacingOccurrences(of: ",", with: "."))
                        if n != drive.odometer { engine.update(drive.id) { $0.odometer = n } }
                    }
            }
        }
        .padding(.vertical, 4)
        .onAppear { odometer = drive.odometer.map { String(format: "%g", $0) } ?? "" }
    }
}

struct LogView: View {
    @EnvironmentObject var engine: Engine
    var body: some View {
        List(engine.log) { line in
            VStack(alignment: .leading, spacing: 2) {
                Text(line.text).font(.subheadline)
                Text(line.t, format: .dateTime.month().day().hour().minute().second()).font(.caption).foregroundStyle(.secondary)
            }
        }.navigationTitle("Step by step")
    }
}
