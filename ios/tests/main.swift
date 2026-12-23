import Foundation

var failures = 0

func eq<T: Equatable>(_ actual: T, _ expected: T, _ name: String) {
    if actual == expected {
        print("  ok: \(name)")
    } else {
        failures += 1
        print("  FAIL: \(name) (expected \(expected), got \(actual))")
    }
}

// MARK: Addresses, as in UrlNormalizeTest.java

print("Address")
eq(Address.normalize("a b\tc\nd\re\r\nf\u{0B}g"), "https://abcdefg", "white space is removed")
eq(Address.normalize("https://ss.example.ts.net:7443"), "https://ss.example.ts.net:7443", "the letter s is not white space")
eq(Address.normalize("https://pc.ts.net:7443"), "https://pc.ts.net:7443", "a complete address stays as it is")
eq(Address.normalize("https://pc.ts.net:7443/"), "https://pc.ts.net:7443/", "the final slash stays")
eq(Address.normalize("http://192.0.2.5:7444/?token=abc"), "http://192.0.2.5:7444/?token=abc", "token and query stay")
eq(Address.normalize(" https:// machine . ts . net : 7443 "), "https://machine.ts.net:7443", "spaces around and inside")
eq(Address.normalize("https://mac\thine.ts.net:7443"), "https://machine.ts.net:7443", "tab in the host name")
eq(Address.normalize("pc.ts.net:7443"), "https://pc.ts.net:7443", "https is the default")
eq(Address.normalize("192.0.2.5:7444"), "http://192.0.2.5:7444", "a host in the local network (port 7444) has http, not https")
eq(Address.normalize("192.0.2.5:7444/?token=abc"), "http://192.0.2.5:7444/?token=abc", "... also with a token")
eq(Address.normalize("https://192.0.2.5:7444"), "https://192.0.2.5:7444", "... but a typed scheme stays")
eq(Address.normalize("https://pc.ts.net"), "https://pc.ts.net", "without a port")
eq(Address.normalize("[fd7a:115c:a1e0::1]:7443"), "https://[fd7a:115c:a1e0::1]:7443", "IPv6 address")
eq(Address.normalize("HTTP://192.0.2.5:7444/T/AbC"), "http://192.0.2.5:7444/T/AbC", "scheme in capital letters, as in the QR code of a host")
for bad in ["", "   ", "ftp://pc.ts.net", "://pc.ts.net", "https://", "javascript:alert(1)", "tailscale://pc", "https://:7443"] {
    eq(Address.normalize(bad), nil, "refused: \"\(bad)\"")
}

eq(Address.origin(of: "https://PC.ts.net/a?b#c"), "https://pc.ts.net:443", "origin with the default port")
eq(Address.origin(of: "HTTP://pc.ts.net"), "http://pc.ts.net:80", "origin with the default port of http")
eq(Address.origin(of: "https://pc.ts.net:7443"), "https://pc.ts.net:7443", "origin with a port")
eq(Address.origin(of: "https://[FD7A::1]:7443/"), Address.origin("https", "fd7a::1", 7443), "origin of an IPv6 address")
eq(Address.origin(of: "https://pc.ts.net"), Address.origin("https", "pc.ts.net", 0), "port 0 of WebKit is the default port")
eq(Address.origin(of: "https://пк.example.org:7443"), "https://xn--j1aj.example.org:7443", "origin of an international name")
eq(Address.origin(of: "about:blank"), nil, "a page without a host has no origin")
eq(Address.origin(of: "https://pc.ts.net") == Address.origin(of: "http://pc.ts.net"), false, "another scheme is another origin")
eq(Address.origin(of: "https://pc.ts.net") == Address.origin(of: "https://pc.ts.net:7443"), false, "another port is another origin")

eq(Address.fingerprint(Data("abc".utf8)),
   "BA:78:16:BF:8F:01:CF:EA:41:41:40:DE:5D:AE:22:23:B0:03:61:A3:96:17:7A:9C:B4:10:FF:61:F2:00:15:AD", "fingerprint")

// MARK: My Devices, as in DeviceTest.java

print("Device")
let now = Date(timeIntervalSince1970: 1_800_000_000)
let hour: TimeInterval = 60 * 60
let day = 24 * hour

func url(_ name: String) -> String { "https://\(name).example.ts.net:7443" }
func online(_ name: String, _ latency: Int? = nil) -> Device { Device(url: url(name), name: name, status: .online, latency: latency) }
func offline(_ name: String, _ seen: Date? = nil) -> Device { Device(url: url(name), name: name, status: .offline, lastSeen: seen) }
func checking(_ name: String) -> Device { Device(url: url(name), name: name, status: .checking, lastSeen: now - hour) }
func merge(_ known: [Device] = [], _ reported: [Device] = [], _ probed: [Device] = [], finished: Bool = true) -> [Device] {
    Device.merge(known: known, reported: reported, probed: probed, now: now, finished: finished)
}
/// "name status latency" of every row, in order.
func show(_ list: [Device]) -> String {
    list.map { "\($0.name) \($0.status)" + ($0.latency.map { " \($0)" } ?? "") }.joined(separator: ", ")
}

eq(Device.baseURL(" https://PC.Example.ts.net:7443/?token=abc#x "), "https://pc.example.ts.net:7443", "baseURL keeps scheme, host and port only")
eq(Device.baseURL("https://pc.example.ts.net.:443/"), "https://pc.example.ts.net", "baseURL drops the final dot and the default port")
for bad in ["http://pc.example.ts.net:7443", "https://100.64.0.7:7443", "https://[fd7a:115c:a1e0::1]:7443", "https://pc:7443",
            "https://user@pc.example.ts.net", "javascript:alert(1)", "not an address", ""] {
    eq(Device.baseURL(bad), nil, "baseURL refuses \"\(bad)\"")
}
eq(Device.baseURL(nil), nil, "baseURL(nil) == nil")

eq(Device.peerURL(url("b"), reporter: url("a")), url("b"), "peerURL accepts the same tailnet")
eq(Device.peerURL("https://shared.other.ts.net:7443", reporter: url("a")), "https://shared.other.ts.net:7443", "peerURL accepts a computer shared from another tailnet")
eq(Device.peerURL("https://evil.example.com:7443", reporter: url("a")), nil, "peerURL refuses a public host")
eq(Device.peerURL("http://b.example.ts.net:7443", reporter: url("a")), nil, "peerURL refuses http")
eq(Device.peerURL("https://b.vpn.example.org", reporter: "https://a.vpn.example.org"), "https://b.vpn.example.org", "peerURL accepts the same own domain")
eq(Device.peerURL("https://b.example.org", reporter: "https://a.vpn.example.org"), nil, "peerURL refuses another domain")

eq(Device.isTailscale(ip: [100, 64, 0, 1]), true, "100.64.0.1 is a Tailscale address")
eq(Device.isTailscale(ip: [100, 127, 255, 254]), true, "100.127.255.254 is a Tailscale address")
eq(Device.isTailscale(ip: [100, 128, 0, 1]), false, "100.128.0.1 is not")
eq(Device.isTailscale(ip: [100, 63, 0, 1]), false, "100.63.0.1 is not")
eq(Device.isTailscale(ip: [192, 168, 0, 1]), false, "192.168.0.1 is not")
eq(Device.isTailscale(ip: [0xFD, 0x7A, 0x11, 0x5C, 0xA1, 0xE0] + [UInt8](repeating: 0, count: 10)), true, "fd7a:115c:a1e0:: is a Tailscale address")
eq(Device.isTailscale(ip: [UInt8](repeating: 0, count: 16)), false, "another IPv6 address is not")

eq(Device.parse(time: "2027-01-15T08:00:00Z"), now, "time in UTC")
eq(Device.parse(time: "2027-01-15T01:00:00.123456789-07:00"), now, "time with offset and nanoseconds")
for bad in ["0001-01-01T00:00:00Z", "", "yesterday"] { eq(Device.parse(time: bad), nil, "unknown time: \"\(bad)\"") }
eq(Device.parse(time: nil), nil, "no time")

eq(Device(url: url("pc-7"), name: "  ", status: .online).name, "pc-7", "without a name the machine name is shown")

// first search from one computer: it reports the others, and answers for itself
eq(show(merge([], [online("mac"), offline("old", now - day)], [online("pc", 12), online("mac", 9)])),
   "mac online 9, pc online 12, old offline", "asked and reported computers are joined, switched-off ones last")
eq(show(merge([], [online("mac")])), "mac online", "online for another computer but silent for this device: still offered")
eq(show(merge([], [offline("mac"), online("mac")])), "mac online", "two reports disagree: online wins (1)")
eq(show(merge([], [online("mac"), offline("mac")])), "mac online", "two reports disagree: online wins (2)")
eq(show(merge([], [offline("mac")], [online("mac", 5)])), "mac online 5", "an answer to this device beats a report")

let renamed = Device(url: url("mac"), name: "Studio", status: .online)
let own = Device(url: url("mac"), name: "Someone's Mac", status: .online, latency: 5)
eq(merge([], [renamed], [own])[0].name, "Studio", "the name of the report is kept")
eq(merge([], [], [own])[0].name, "Someone's Mac", "without a report the own name is shown")

// later searches
let known = [checking("a"), checking("b")]
eq(show(merge(known, [], [online("b", 7)], finished: false)), "a checking, b online 7", "while searching, the others keep their status and place")
eq(show(merge(known, [], [online("b", 7)])), "b online 7, a offline", "after the search, a silent computer is offline")
eq(show(merge(known)), "a offline, b offline", "nobody answers: the known computers stay, offline")
eq(merge(known)[0].lastSeen, now - hour, "... with the time they were last online")
eq(show(merge([offline("a", now - 31 * day), offline("b", now - 29 * day)])), "b offline", "forgotten after 30 days")
eq(merge([offline("a", now - hour)], [offline("a")])[0].lastSeen, now - hour, "a report without a time keeps the known one")
eq(merge([], [offline("a", now - day)])[0].lastSeen, now - day, "a report brings the time")
eq(show(merge([], [online("b"), online("A"), online("c")])), "A online, b online, c online", "sorted by name, ignoring case")

let saved = Device(url: url("mac"), name: "Studio", status: .online)
eq(merge([saved], [], [own], finished: false)[0].name, "Studio", "while the reports are missing, the name of the last search stays")
eq(merge([saved], [], [own])[0].name, "Someone's Mac", "... but not longer")

// answers of the hosts
func json(_ text: String) -> Data { Data(text.utf8) }
let answer = Device.parse(device: json(#"{"service":"tailremote","name":"PC","deviceType":"desktop"}"#), url: url("pc"), latency: 3)
eq(answer, Device(url: url("pc"), name: "PC", status: .online, latency: 3), "/api/device")
eq(Device.parse(device: json(#"{"service":"other","name":"PC"}"#), url: url("pc"), latency: 3), nil, "/api/device of another program")
eq(Device.parse(device: json("<html>"), url: url("pc"), latency: 3), nil, "/api/device is no JSON")

let peers = Device.parse(peers: json("""
    [{"name":"Mac","url":"https://mac.example.ts.net:7443/","available":true,"latencyMs":4},
     {"name":"Old","url":"https://old.example.ts.net:7443","available":false,"lastSeen":"2027-01-15T08:00:00.5Z"},
     {"name":null,"url":"https://pc.example.ts.net:7443"},
     {"name":"Evil","url":"https://evil.example.com","available":true},
     {"name":"No address"}]
    """), reporter: url("a"))
eq(peers.map(show), "Mac online, Old offline, pc offline", "/api/peers: only computers of the same network")
eq(peers?[1].lastSeen, now, "/api/peers: last time online")
eq(Device.parse(peers: json("[]"), reporter: url("a")), [], "/api/peers: nobody else")
eq(Device.parse(peers: json(#"{"error":"no"}"#), reporter: url("a")), nil, "/api/peers: no list")

// MARK: What the app remembers

print("Store")
let suite = "tailremote.tests"
let defaults = UserDefaults(suiteName: suite)!
defaults.removePersistentDomain(forName: suite)
var store = Store(defaults)
eq(store.server, "", "no server at first")
eq(store.keepScreenOn, true, "the screen stays on by default")
eq(store.ignoreSslErrors, true, "self-signed certificates are allowed by default")

store.use("https://a.ts.net:7443", now: now)
store.use("https://b.ts.net", now: now + 1)
store.use("https://A.ts.net:7443/?token=x", now: now + 2)
eq(store.saved.map(\.url), ["https://A.ts.net:7443/?token=x", "https://b.ts.net"], "one entry per host and port, newest first")
eq(store.saved[0], Store.Server(url: "https://A.ts.net:7443/?token=x", name: "A.ts.net", last: 1_800_000_002_000), "name and time of an entry")
store.use("https://b.ts.net:443/", now: now + 3)
eq(store.saved.count, 2, "the default port is the same address")
store.use("http://b.ts.net:7444", now: now + 4)
eq(store.saved.count, 3, "another scheme and port is another address")
for i in 1...9 { store.use("https://pc\(i).ts.net", now: now) }
eq(store.saved.map(\.name), (2...9).reversed().map { "pc\($0).ts.net" }, "at most 8 servers")
store.forget("https://pc9.ts.net")
store.forget("https://nobody.ts.net")
eq(store.saved.count, 7, "one server removed")
eq(store.server, "https://pc9.ts.net", "the current server stays")

let origin = "https://192.0.2.5:7444"
eq(store.trust("AA", for: origin), .unknown, "first certificate of a host")
store.pin("AA", for: origin)
eq(store.trust("AA", for: origin), .trusted, "the same certificate")
eq(store.trust("BB", for: origin), .changed, "another certificate")
eq(store.trust("AA", for: "https://192.0.2.5:7445"), .unknown, "another port of the same host")
store.ignoreSslErrors = false
eq(store.trust("AA", for: origin), .notAllowed, "switched off: nothing is trusted")
store.ignoreSslErrors = true
store.pin("BB", for: origin)
eq(store.trust("BB", for: origin), .trusted, "trusted again after a change")

store.keepScreenOn = false
store.devices = [online("a", 4), offline("b", now)]
store = Store(defaults)
eq(store.saved.count, 7, "servers are still there after a restart")
eq(store.server, "https://pc9.ts.net", "current server, too")
eq(store.keepScreenOn, false, "settings, too")
eq(store.trust("BB", for: origin), .trusted, "certificates, too")
eq(store.devices, [online("a", 4), offline("b", now)], "devices, too")
defaults.removePersistentDomain(forName: suite)

// MARK: Texts

print("Texts")
let folder = URL(filePath: CommandLine.arguments[1])

/// key → language → text
func catalog(_ name: String) throws -> [String: [String: String]] {
    struct Catalog: Decodable {
        struct Entry: Decodable { let localizations: [String: Localization] }
        struct Localization: Decodable { let stringUnit: Unit }
        struct Unit: Decodable { let value: String }
        let strings: [String: Entry]
    }
    return try JSONDecoder().decode(Catalog.self, from: Data(contentsOf: folder.appending(path: name)))
        .strings.mapValues { $0.localizations.mapValues(\.stringUnit.value) }
}

let texts = try catalog("Localizable.xcstrings")
for (name, strings) in [("Localizable", texts), ("InfoPlist", try catalog("InfoPlist.xcstrings"))] {
    eq(strings.filter { Set($0.value.keys) != ["en", "ko", "ru"] || $0.value.values.contains("") }.keys.sorted(), [],
       "\(name): every text is there in English, Korean and Russian")
    eq(strings.filter { text in
        Set(text.value.values.map { $0.matches(of: /%(\d\$)?(@|lld|d|%)/).map { String($0.output.0) }.sorted() }).count > 1
    }.keys.sorted(), [], "\(name): with the same placeholders")
}

let sources = try FileManager.default.contentsOfDirectory(at: folder, includingPropertiesForKeys: nil)
    .filter { $0.pathExtension == "swift" }.map { try String(contentsOf: $0, encoding: .utf8) }.joined()
let used = Set(sources.matches(of: /"([a-z]+(_[a-z]+)+)"/).map { String($0.output.1) })
eq(used.subtracting(texts.keys).sorted(), [], "every text in the code exists")
eq(Set(texts.keys).subtracting(used).sorted(), [], "every text is used")

print(failures == 0 ? "all passed" : "FAILED: \(failures)")
exit(failures == 0 ? 0 : 1)
