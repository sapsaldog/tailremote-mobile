import CryptoKit
import Foundation

/// Rules for server addresses, the same as in the Android app.
nonisolated enum Address {

    /// Port of a host in the local network; the host serves it as plain http.
    private static let lanPort = 7444

    /// What was typed or scanned → an http or https address, or nil.
    static func normalize(_ raw: String) -> String? {
        var text = raw.filter { !$0.isWhitespace }
        if let separator = text.range(of: "://"), separator.lowerBound > text.startIndex {
            // the QR code of a host is in capital letters: HTTP://192.0.2.5:7444/T/…
            let scheme = text[..<separator.lowerBound].lowercased()
            guard scheme == "http" || scheme == "https" else { return nil }
            text.replaceSubrange(..<separator.lowerBound, with: scheme)
        } else {
            let isLAN = URLComponents(string: "https://" + text)?.port == lanPort
            text = (isLAN ? "http://" : "https://") + text
        }
        return origin(of: text) == nil ? nil : text
    }

    /// "https://PC.example.ts.net/x" → "https://pc.example.ts.net:443"
    static func origin(of address: String) -> String? {
        guard let parts = URLComponents(string: address), let scheme = parts.scheme,
              let host = parts.encodedHost, !host.isEmpty else { return nil }
        return origin(scheme, host, parts.port ?? 0)
    }

    static func origin(_ scheme: String, _ host: String, _ port: Int) -> String {
        let scheme = scheme.lowercased()
        let host = host.lowercased().trimmingCharacters(in: ["[", "]"])
        return "\(scheme)://\(host):\(port > 0 ? port : scheme == "https" ? 443 : 80)"
    }

    static func host(of address: String) -> String {
        URLComponents(string: address)?.host ?? address
    }

    /// SHA-256 of a certificate in DER form, as "AB:CD:…"
    static func fingerprint(_ certificate: Data) -> String {
        SHA256.hash(data: certificate).map { String(format: "%02X", $0) }.joined(separator: ":")
    }
}
