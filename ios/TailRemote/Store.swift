import Foundation
import Observation

/// What the app remembers: servers, settings, trusted certificates and the device list.
@Observable
final class Store {

    /// The settings tab of the page reads these names; `last` is in milliseconds since 1970.
    struct Server: Codable, Equatable {
        let url: String
        let name: String
        let last: Int64
    }

    enum Trust { case trusted, unknown, changed, notAllowed }

    private static let maxSaved = 8

    /// The server of the web screen, with everything that was typed after the host, such as a token.
    private(set) var server: String { didSet { defaults.set(server, forKey: "server") } }
    /// Newest first.
    private(set) var saved: [Server] { didSet { save(saved, "saved") } }
    var keepScreenOn: Bool { didSet { defaults.set(keepScreenOn, forKey: "keepScreenOn") } }
    var ignoreSslErrors: Bool { didSet { defaults.set(ignoreSslErrors, forKey: "ignoreSslErrors") } }
    var devices: [Device] { didSet { save(devices, "devices") } }

    @ObservationIgnored private let defaults: UserDefaults

    init(_ defaults: UserDefaults = .standard) {
        func load<T: Decodable>(_ key: String) -> [T] {
            defaults.data(forKey: key).flatMap { try? JSONDecoder().decode([T].self, from: $0) } ?? []
        }
        self.defaults = defaults
        server = defaults.string(forKey: "server") ?? ""
        saved = load("saved")
        keepScreenOn = defaults.object(forKey: "keepScreenOn") as? Bool ?? true
        ignoreSslErrors = defaults.object(forKey: "ignoreSslErrors") as? Bool ?? true
        devices = load("devices")
    }

    private func save(_ list: some Encodable, _ key: String) {
        defaults.set(try? JSONEncoder().encode(list), forKey: key)
    }

    // MARK: Servers

    /// Makes `url` the current server and puts it first in the list. One entry per scheme, host and port.
    func use(_ url: String, now: Date = .now) {
        let entry = Server(url: url, name: Address.host(of: url), last: Int64(now.timeIntervalSince1970 * 1000))
        let origin = Address.origin(of: url)
        server = url
        saved = [entry] + saved.filter { Address.origin(of: $0.url) != origin }.prefix(Self.maxSaved - 1)
    }

    func forget(_ url: String) {
        saved.removeAll { $0.url == url }
    }

    // MARK: Certificates that the system does not accept

    func trust(_ fingerprint: String, for origin: String) -> Trust {
        guard ignoreSslErrors else { return .notAllowed }
        guard let pinned = defaults.string(forKey: "pin://" + origin) else { return .unknown }
        return pinned == fingerprint ? .trusted : .changed
    }

    func pin(_ fingerprint: String, for origin: String) {
        defaults.set(fingerprint, forKey: "pin://" + origin)
    }
}
