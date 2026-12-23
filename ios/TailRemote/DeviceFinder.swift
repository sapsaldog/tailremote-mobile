import Foundation
import Network
import Observation

/// Finds the computers for "My Devices" while the home screen is visible.
///
/// An app cannot read the device list of the Tailscale app, and no Tailscale API key is needed here either:
/// every TailRemote host answers GET /api/peers inside the tailnet with the other computers it sees. One known
/// computer is enough:
///  1. ask every known computer (listed before, saved server, announced on the local network) for /api/device,
///     and the first ones that answer for /api/peers as well;
///  2. ask the computers learned that way for /api/device too, which shows whether this iPhone reaches them and how fast;
///  3. save the list, so that the next search has more computers to start from.
@Observable
final class DeviceFinder {

    private(set) var isSearching = false
    /// Computers are known, but none of them answered: usually Tailscale is off on this iPhone.
    private(set) var nobodyAnswered = false
    private var isAsked = false                                 // the user waits for the result

    @ObservationIgnored private let store: Store
    @ObservationIgnored private var announced: Set<String> = []
    @ObservationIgnored private var searchAgain = false
    @ObservationIgnored private var pause: Task<Void, Never>?

    init(store: Store) {
        self.store = store
    }

    /// The search that repeats every few seconds stays silent.
    var showsProgress: Bool {
        isSearching && (isAsked || store.devices.isEmpty || store.devices.contains { $0.status == .checking })
    }

    /// Key of the text above the list.
    var hint: String? {
        if nobodyAnswered, !store.devices.contains(where: { $0.status == .online }) { return "devices_unreachable" }
        if store.devices.isEmpty { return isSearching ? "devices_looking" : "devices_empty" }
        return nil
    }

    /// Searches again and again until its task is cancelled.
    func run() async {
        let browser = browse()
        defer { browser.cancel() }
        for index in store.devices.indices where store.devices[index].status == .online {
            store.devices[index].status = .checking
        }
        while !Task.isCancelled {
            searchAgain = false
            await search()
            if searchAgain { continue }
            isAsked = false
            // the VPN of an iPhone that was just unlocked needs a moment
            await rest(nobodyAnswered ? .seconds(4) : .seconds(10))
        }
    }

    func refresh() {
        isAsked = true
        startSoon()
    }

    private func startSoon() {
        searchAgain = true
        pause?.cancel()
    }

    private func rest(_ duration: Duration) async {
        let pause = Task { _ = try? await Task.sleep(for: duration) }
        self.pause = pause
        await withTaskCancellationHandler { await pause.value } onCancel: { pause.cancel() }
    }

    // MARK: Search

    private enum Answer {
        case device(Device?)
        case peers([Device]?)
        case timeUp
    }

    private var startingPoints: Set<String> {
        Set(store.devices.map(\.url) + store.saved.compactMap { Device.baseURL($0.url) }).union(announced)
    }

    private func search() async {
        let known = store.devices
        let start = startingPoints
        nobodyAnswered = nobodyAnswered && !start.isEmpty
        guard !start.isEmpty else { return }                    // a computer announced on the local network starts the search
        isSearching = true
        defer { isSearching = false }

        var probed: [Device] = [], reported: [Device] = []
        func show(finished: Bool) {
            store.devices = Device.merge(known: known, reported: reported, probed: probed, now: .now, finished: finished)
        }

        await withTaskGroup(of: Answer.self) { group in
            var asked = start
            var canList: [String] = []
            var listsMissing = 2                                // each computer leaves itself out and may miss another
            var pending = start.count
            for url in start {
                let isUnverified = announced.contains(url) && !known.contains { $0.url == url }
                group.addTask { .device(await Self.askDevice(url, mustBeInTailnet: isUnverified)) }
            }
            group.addTask {
                try? await Task.sleep(for: .seconds(12))
                return .timeUp
            }
            for await answer in group {
                pending -= 1
                switch answer {
                case .device(let device?):
                    probed.append(device)
                    canList.append(device.url)
                case .device(nil):
                    break
                case .peers(let list?):
                    reported += list
                    for device in list where device.status == .online && asked.insert(device.url).inserted {
                        pending += 1
                        group.addTask { .device(await Self.askDevice(device.url, mustBeInTailnet: false)) }
                    }
                case .peers(nil):
                    listsMissing += 1                           // no list from this one: ask another
                case .timeUp:
                    pending = 0
                }
                while listsMissing > 0, !canList.isEmpty {
                    let url = canList.removeFirst()
                    listsMissing -= 1
                    pending += 1
                    group.addTask { .peers(await Self.askPeers(url)) }
                }
                if pending == 0 || Task.isCancelled { break }
                // do not let the ones that are switched off hold up the others
                if case .device(_?) = answer { show(finished: false) }
            }
            group.cancelAll()
        }
        guard !Task.isCancelled else { return }                 // the home screen was left
        show(finished: true)
        nobodyAnswered = probed.isEmpty
    }

    // MARK: Requests

    /// Asks a computer about itself; nil if it does not answer as TailRemote.
    private nonisolated static func askDevice(_ url: String, mustBeInTailnet: Bool) async -> Device? {
        if mustBeInTailnet, await !isInTailnet(Address.host(of: url)) { return nil }
        guard var (answer, latency) = await get(url + "/api/device", timeout: 4) else { return nil }
        // the first request includes the TLS handshake
        if latency > 100, let second = await get(url + "/api/device", timeout: 4) { (answer, latency) = second }
        return Device.parse(device: answer, url: url, latency: max(1, latency))
    }

    /// Asks a computer about the others. It takes a few seconds if that computer waits for a sleeping one.
    private nonisolated static func askPeers(_ url: String) async -> [Device]? {
        guard let (answer, _) = await get(url + "/api/peers", timeout: 8) else { return nil }
        return Device.parse(peers: answer, reporter: url)
    }

    private static let session: URLSession = {
        let configuration = URLSessionConfiguration.ephemeral
        configuration.httpCookieStorage = nil
        configuration.urlCache = nil
        return URLSession(configuration: configuration, delegate: NoRedirects(), delegateQueue: nil)
    }()

    private nonisolated final class NoRedirects: NSObject, URLSessionTaskDelegate {
        func urlSession(_ session: URLSession, task: URLSessionTask, willPerformHTTPRedirection response: HTTPURLResponse,
                        newRequest request: URLRequest, completionHandler: @escaping @Sendable (URLRequest?) -> Void) {
            completionHandler(nil)
        }
    }

    /// The answer and how long it took, in milliseconds.
    private nonisolated static func get(_ address: String, timeout: TimeInterval) async -> (Data, Int)? {
        guard let url = URL(string: address) else { return nil }
        var request = URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: timeout)
        request.setValue("application/json", forHTTPHeaderField: "Accept")
        let clock = ContinuousClock(), start = clock.now
        guard let (bytes, response) = try? await session.bytes(for: request),
              (response as? HTTPURLResponse)?.statusCode == 200 else { return nil }
        var answer = Data()
        do {
            for try await byte in bytes {
                answer.append(byte)
                if answer.count > 256 * 1024 { return nil }
            }
        } catch {
            return nil
        }
        return (answer, Int((clock.now - start) / .milliseconds(1)))
    }

    // MARK: Computers announced on the local network

    /// TailRemote hosts announce themselves with Bonjour; "url" in the TXT record is the address in the tailnet.
    private func browse() -> NWBrowser {
        let browser = NWBrowser(for: .bonjourWithTXTRecord(type: "_tailremote._tcp", domain: nil), using: NWParameters())
        browser.browseResultsChangedHandler = { [weak self] results, _ in
            let urls = results.compactMap { result -> String? in
                guard case .bonjour(let record) = result.metadata else { return nil }
                return Device.baseURL(record["url"])
            }
            MainActor.assumeIsolated { self?.found(urls) }
        }
        browser.start(queue: .main)
        return browser
    }

    private func found(_ urls: [String]) {
        for url in urls where Device.isTailscale(url) && !startingPoints.contains(url) {
            announced.insert(url)
            startSoon()
        }
    }

    /// Anybody on the same Wi-Fi can announce an address. Accept it only if the name leads to Tailscale
    /// addresses, which this iPhone can only reach inside its own tailnet.
    @concurrent private nonisolated static func isInTailnet(_ host: String) async -> Bool {
        var list: UnsafeMutablePointer<addrinfo>?
        guard getaddrinfo(host, nil, nil, &list) == 0, let list else { return false }
        defer { freeaddrinfo(list) }
        return sequence(first: list, next: \.pointee.ai_next).allSatisfy { entry in
            // the bytes of the address follow after port and, for IPv6, flow label
            let isIPv4 = entry.pointee.ai_family == AF_INET
            let address = UnsafeRawBufferPointer(start: entry.pointee.ai_addr, count: Int(entry.pointee.ai_addrlen))
            return Device.isTailscale(ip: Array(address.dropFirst(isIPv4 ? 4 : 8).prefix(isIPv4 ? 4 : 16)))
        }
    }
}
