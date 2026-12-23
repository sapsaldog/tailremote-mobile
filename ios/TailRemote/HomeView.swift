import SwiftUI

/// Computers, recent connections and the address field.
struct HomeView: View {
    let store: Store
    let open: (String) -> Void

    @State private var finder: DeviceFinder
    @State private var address = ""
    @State private var isScanning = false
    @State private var toast: String?
    @Environment(\.scenePhase) private var scenePhase

    init(store: Store, open: @escaping (String) -> Void) {
        self.store = store
        self.open = open
        _finder = State(initialValue: DeviceFinder(store: store))
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 28) {
                VStack(spacing: 12) {
                    Image("Logo").resizable().frame(width: 64, height: 64)
                    Text(verbatim: "TailRemote").font(.title2.bold())
                }
                .frame(maxWidth: .infinity)
                .accessibilityElement(children: .combine)

                devices
                recents
                Divider().overlay(.outline)
                addressForm
                languageButton
            }
            .padding(24)
            .frame(maxWidth: 640)
            .frame(maxWidth: .infinity)
        }
        .scrollDismissesKeyboard(.interactively)
        .foregroundStyle(.ink)
        .tint(.accent)
        .background(Color.background)
        .toast($toast)
        .fullScreenCover(isPresented: $isScanning) {
            ScanView(toast: $toast) { address = $0 }
        }
        .task(id: scenePhase) {
            if scenePhase == .active { await finder.run() }
        }
    }

    private func connect(_ raw: String) {
        if let address = Address.normalize(raw) {
            open(address)
        } else {
            toast = text("home_bad_url")
        }
    }

    private func header(_ key: LocalizedStringKey) -> some View {
        Text(key)
            .font(.caption2)
            .textCase(.uppercase)
            .foregroundStyle(.faint)
            .accessibilityAddTraits(.isHeader)
    }

    // MARK: My Devices

    private var devices: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack(spacing: 8) {
                header("devices_title")
                if finder.showsProgress { ProgressView().controlSize(.mini) }
                Spacer()
                Button("devices_refresh", systemImage: "arrow.clockwise", action: finder.refresh)
                    .labelStyle(.iconOnly)
                    .font(.footnote.weight(.semibold))
                    .foregroundStyle(.faint)
                    .frame(width: 44, height: 44)
                    .contentShape(.rect)
                    .padding(.trailing, -14)
            }
            .frame(height: 24)
            if let hint = finder.hint {
                Text(text(hint)).font(.footnote).foregroundStyle(.faint)
            }
            ForEach(store.devices) { device in
                DeviceRow(device: device) { connect(device.url) }
            }
        }
    }

    // MARK: Recent connections

    private var recents: some View {
        VStack(alignment: .leading, spacing: 8) {
            header("home_recent")
            if store.saved.isEmpty {
                Text("home_no_recents").font(.footnote).foregroundStyle(.fainter)
            }
            ForEach(store.saved.prefix(3), id: \.url) { server in
                HStack(spacing: 0) {
                    Button { connect(server.url) } label: {
                        VStack(alignment: .leading, spacing: 2) {
                            Text(server.name).font(.subheadline).foregroundStyle(.ink)
                            Text(server.url).font(.caption).foregroundStyle(.faint)
                        }
                        .lineLimit(1)
                        .truncationMode(.middle)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .padding(.leading, 14)
                        .padding(.vertical, 12)
                        .contentShape(.rect)
                    }
                    Button("recent_remove", systemImage: "xmark") { store.forget(server.url) }
                        .labelStyle(.iconOnly)
                        .font(.footnote)
                        .foregroundStyle(.faint)
                        .frame(width: 48, height: 48)
                        .contentShape(.rect)
                }
                .buttonStyle(.plain)
                .box()
            }
        }
    }

    // MARK: Address

    private var addressForm: some View {
        VStack(alignment: .leading, spacing: 12) {
            header("home_address")
            HStack(spacing: 8) {
                TextField("home_address", text: $address, prompt: Text(text("setup_hint")).foregroundStyle(.fainter))
                    .font(.subheadline)
                    .keyboardType(.URL)
                    .textContentType(.URL)
                    .textInputAutocapitalization(.never)
                    .autocorrectionDisabled()
                    .submitLabel(.go)
                    .onSubmit { connect(address) }
                    .padding(.horizontal, 14)
                    .frame(minHeight: 48)
                    .box()
                Button("qr_desc", systemImage: "qrcode.viewfinder") { isScanning = true }
                    .labelStyle(.iconOnly)
                    .font(.title3)
                    .foregroundStyle(.ink)
                    .frame(width: 48, height: 48)
                    .box()
            }
            Button { connect(address) } label: {
                Text("setup_connect").font(.callout.bold()).frame(maxWidth: .infinity, minHeight: 36)
            }
            .buttonStyle(.borderedProminent)
            .buttonBorderShape(.roundedRectangle(radius: 12))
            // not Text("setup_help"): that would turn the example addresses into links
            Text(text("setup_help")).font(.caption).foregroundStyle(.fainter).lineSpacing(3).padding(.top, 6)
        }
    }

    // MARK: Language

    /// iOS keeps a language for each app: the button opens the page of the app in the Settings.
    private var languageButton: some View {
        Button {
            if let url = URL(string: UIApplication.openSettingsURLString) { UIApplication.shared.open(url) }
        } label: {
            Label(text("language_current", text("language_name")), systemImage: "globe")
                .font(.footnote)
                .foregroundStyle(.faint)
                .frame(maxWidth: .infinity, minHeight: 44)
        }
    }
}

private struct DeviceRow: View {
    let device: Device
    let connect: () -> Void

    var body: some View {
        let isOffline = device.status == .offline
        HStack(spacing: 12) {
            Image(systemName: "desktopcomputer").font(.title3).foregroundStyle(.faint).opacity(isOffline ? 0.5 : 1)
                .accessibilityHidden(true)
            VStack(alignment: .leading, spacing: 3) {
                Text(device.name).font(.subheadline).lineLimit(1).opacity(isOffline ? 0.6 : 1)
                HStack(spacing: 6) {
                    Circle().fill(device.status == .online ? .online : .fainter).frame(width: 7, height: 7)
                    Text(status).font(.caption).foregroundStyle(.faint).lineLimit(1).monospacedDigit()
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            // like on the Mac: a computer that is off has no button
            if !isOffline {
                Button(action: connect) {
                    Text("devices_connect").font(.subheadline.bold()).frame(minWidth: 52, minHeight: 30)
                }
                .buttonStyle(.borderedProminent)
                .buttonBorderShape(.roundedRectangle(radius: 10))
                .accessibilityLabel(text("devices_connect_desc", device.name))
            }
        }
        .padding(.leading, 14)
        .padding(.trailing, 10)
        .padding(.vertical, 10)
        .frame(minHeight: 68)
        .box()
    }

    private var status: String {
        switch device.status {
        case .checking: return text("devices_checking")
        case .online: return device.latency.map { text("devices_latency", $0) } ?? text("devices_online")
        case .offline: break
        }
        guard let seen = device.lastSeen else { return text("devices_offline") }
        let minutes = max(0, Int(-seen.timeIntervalSinceNow / 60))
        let ago = minutes < 1 ? text("time_just_now")
            : minutes < 60 ? text("time_min_ago", minutes)
            : minutes < 24 * 60 ? text("time_hour_ago", minutes / 60)
            : text("time_day_ago", minutes / (24 * 60))
        return text("devices_offline_since", ago)
    }
}
