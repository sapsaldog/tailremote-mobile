import Foundation

/// One computer in "My Devices", plus the rules for building the list. The same rules as in the Android app.
nonisolated struct Device: Codable, Equatable, Identifiable {
    enum Status: String, Codable { case checking, online, offline }

    /// Address of the TailRemote host as returned by `baseURL`; also the identity of the computer.
    let url: String
    let name: String
    var status: Status
    /// Round trip from this iPhone or iPad in milliseconds.
    var latency: Int?
    /// Last time it was online.
    var lastSeen: Date?

    var id: String { url }

    init(url: String, name: String?, status: Status, latency: Int? = nil, lastSeen: Date? = nil) {
        let name = name?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
        self.url = url
        self.name = name.isEmpty ? String(Address.host(of: url).prefix { $0 != "." }) : name
        self.status = status
        self.latency = latency
        self.lastSeen = lastSeen
    }

    // MARK: Building the list

    /// A computer nobody has reported for this long disappears from the list.
    static let forgetAfter: TimeInterval = 30 * 24 * 60 * 60

    /// - known: the list shown before, or saved last time
    /// - reported: what the asked computers say about the others
    /// - probed: computers that answered this device directly
    /// - finished: false while answers are still missing; computers without one keep their old status
    static func merge(known: [Device], reported: [Device], probed: [Device], now: Date, finished: Bool) -> [Device] {
        let before = Dictionary(known.map { ($0.url, $0) }, uniquingKeysWith: { $1 })
        var list: [String: Device] = [:]
        for var device in reported {
            // two computers may disagree: one that sees it online wins
            if let other = list[device.url], other.status == .online || device.status != .online { continue }
            device.lastSeen = device.status == .online ? now
                : [device.lastSeen, before[device.url]?.lastSeen].compactMap { $0 }.max()
            list[device.url] = device
        }
        for device in probed {
            // A report carries the name shown in the Tailscale console, the computer itself only its own.
            // The name from the last search stays while the reports are on their way.
            let name = list[device.url]?.name ?? (finished ? nil : before[device.url]?.name) ?? device.name
            list[device.url] = Device(url: device.url, name: name, status: .online, latency: device.latency, lastSeen: now)
        }
        for var device in known where list[device.url] == nil {
            if finished {
                guard let seen = device.lastSeen, now.timeIntervalSince(seen) <= forgetAfter else { continue }
                device.status = .offline
                device.latency = nil
            }
            list[device.url] = device
        }
        return list.values.sorted { a, b in
            if (a.status == .offline) != (b.status == .offline) { return b.status == .offline }
            let order = a.name.localizedStandardCompare(b.name)
            return order == .orderedSame ? a.url < b.url : order == .orderedAscending
        }
    }

    // MARK: Answers of the hosts

    /// GET /api/device: a computer about itself; nil if it is not a TailRemote host.
    static func parse(device data: Data, url: String, latency: Int) -> Device? {
        guard let answer = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
              answer["service"] as? String == "tailremote" else { return nil }
        return Device(url: url, name: answer["name"] as? String, status: .online, latency: latency)
    }

    /// GET /api/peers: a computer about the others in its network.
    static func parse(peers data: Data, reporter: String) -> [Device]? {
        guard let rows = try? JSONSerialization.jsonObject(with: data) as? [[String: Any]] else { return nil }
        return rows.compactMap { row in
            guard let url = peerURL(row["url"] as? String, reporter: reporter) else { return nil }
            return Device(url: url, name: row["name"] as? String,
                          status: row["available"] as? Bool == true ? .online : .offline,
                          lastSeen: parse(time: row["lastSeen"] as? String))
        }
    }

    /// RFC 3339, in whole seconds; nil for missing, broken and the "never" value 0001-01-01.
    static func parse(time raw: String?) -> Date? {
        guard let raw, let date = try? Date(raw.replacing(/\.\d+/, with: ""), strategy: .iso8601),
              date.timeIntervalSince1970 > 0 else { return nil }
        return date
    }

    // MARK: Addresses

    /// "https://PC.example.ts.net:7443/?x" → "https://pc.example.ts.net:7443"; nil unless it is https with a host name.
    static func baseURL(_ raw: String?) -> String? {
        guard let raw = raw?.trimmingCharacters(in: .whitespacesAndNewlines),
              let parts = URLComponents(string: raw), parts.scheme?.lowercased() == "https", parts.user == nil,
              var host = parts.encodedHost?.lowercased() else { return nil }
        if host.hasSuffix(".") { host.removeLast() }
        // an IP address cannot have a valid certificate here, so it could not be asked anyway
        guard host.contains("."), !host.hasPrefix("."), !host.contains(":"),
              !host.allSatisfy({ $0.isNumber || $0 == "." }) else { return nil }
        let port = parts.port ?? 443
        return "https://" + host + (port == 443 ? "" : ":\(port)")
    }

    /// Address of another computer as reported by `reporter`; nil if it is outside the same private network.
    static func peerURL(_ raw: String?, reporter: String) -> String? {
        guard let url = baseURL(raw), let from = baseURL(reporter) else { return nil }
        if isTailscale(url), isTailscale(from) { return url }
        func domain(_ url: String) -> Substring { Address.host(of: url).drop { $0 != "." } }
        return domain(url) == domain(from) ? url : nil
    }

    static func isTailscale(_ url: String) -> Bool {
        Address.host(of: url).hasSuffix(".ts.net")
    }

    /// 100.64.0.0/10 or fd7a:115c:a1e0::/48: addresses that only exist inside a tailnet.
    static func isTailscale(ip: [UInt8]) -> Bool {
        ip.count == 4 ? ip[0] == 100 && ip[1] & 0xC0 == 64 : ip.starts(with: [0xFD, 0x7A, 0x11, 0x5C, 0xA1, 0xE0])
    }
}
