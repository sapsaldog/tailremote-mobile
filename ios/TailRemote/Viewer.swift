import Observation
import UIKit
import WebKit

/// The official viewer of a TailRemote host in a web view, together with the scripts from shared/
/// that are added to the page and the bridge between them and the app.
@Observable
final class Viewer: NSObject {

    struct Failure {
        let message: String
        /// Set if the certificate of the host is not the one that was trusted before.
        var newFingerprint: String?
    }

    /// Added to the page in this order when it has been read. A file that is not in the app is left out.
    private static let scripts = ["i18n.js", "settings-tab.js", "host-input.js", "game-mode.js"]

    @ObservationIgnored let webView: WKWebView
    @ObservationIgnored let goHome: () -> Void
    private(set) var failure: Failure?
    /// The settings tab is in the page.
    private(set) var isReady = false
    private(set) var isGameMode = false
    var isScanning = false
    var toast: String?

    @ObservationIgnored private let store: Store
    @ObservationIgnored private var lastError = ""
    /// Fingerprint of a certificate that was left to the system: if the page cannot be loaded, it may be the reason.
    @ObservationIgnored private var unknownCertificate: String?
    @ObservationIgnored private var downloads: [WKDownload: URL] = [:]
    @ObservationIgnored private var downloaded: [URL] = []
    @ObservationIgnored private var sharing: Task<Void, Never>?
    @ObservationIgnored private weak var shareSheet: UIViewController?

    init(address: String, store: Store, goHome: @escaping () -> Void) {
        self.store = store
        self.goHome = goHome
        let configuration = WKWebViewConfiguration()
        configuration.allowsInlineMediaPlayback = true
        configuration.mediaTypesRequiringUserActionForPlayback = []
        webView = WKWebView(frame: .zero, configuration: configuration)
        super.init()

        webView.isOpaque = false
        webView.backgroundColor = .clear
        webView.scrollView.contentInsetAdjustmentBehavior = .never
        webView.scrollView.isScrollEnabled = false
        webView.scrollView.bounces = false
        webView.allowsLinkPreview = false
        #if DEBUG
        webView.isInspectable = true
        #endif
        webView.navigationDelegate = self
        webView.uiDelegate = self
        configuration.userContentController.add(self, contentWorld: .page, name: "app")
        try? FileManager.default.removeItem(at: Self.downloadFolder)
        store.use(address)
    }

    // MARK: Server

    /// Call it when the web view is on the screen, so that a dialog about the certificate can be shown.
    func start() {
        if webView.url == nil { reload() }
    }

    /// Leaves the page, which tells the host that the session is over, before the web view goes away.
    func close() {
        webView.navigationDelegate = nil
        webView.uiDelegate = nil
        webView.configuration.userContentController.removeAllScriptMessageHandlers()
        webView.loadHTMLString("", baseURL: nil)
        UIApplication.shared.isIdleTimerDisabled = false
        Task { [webView] in
            try? await Task.sleep(for: .seconds(2))
            webView.stopLoading()
        }
    }

    private func connect(_ raw: String) {
        guard let address = Address.normalize(raw) else {
            toast = text("connect_bad_url")
            return
        }
        store.use(address)
        reload()
    }

    /// Opens the address of the server again, with the token it may contain. The page removes the token from its own address.
    func reload() {
        guard let url = URL(string: store.server) else { return }
        failure = nil
        isReady = false
        isGameMode = false
        unknownCertificate = nil
        update()
        webView.load(URLRequest(url: url))
    }

    func trust(_ fingerprint: String) {
        store.pin(fingerprint, for: serverOrigin)
        reload()
    }

    func openInBrowser() {
        openOutside(store.server)
    }

    func scanned(_ code: String) {
        webView.evaluateJavaScript("window.__trOnQrScanned && window.__trOnQrScanned(\(Self.json(code)))", completionHandler: nil)
    }

    private var serverOrigin: String {
        Address.origin(of: store.server) ?? ""
    }

    private func isServer(_ origin: WKSecurityOrigin) -> Bool {
        Address.origin(origin.protocol, origin.host, origin.port) == serverOrigin
    }

    private func openOutside(_ address: String) {
        Task {
            guard let url = URL(string: address), await UIApplication.shared.open(url) else {
                toast = text("link_open_failed")
                return
            }
        }
    }

    private func fail(_ message: String, newFingerprint: String? = nil, log: String) {
        lastError = log
        failure = Failure(message: message, newFingerprint: newFingerprint)
        update()
    }

    // MARK: Scripts in the page

    private struct Settings: Encodable {
        let server: String
        let saved: [Store.Server]
        let keepScreenOn: Bool
        let ignoreSslErrors: Bool
        let version = Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? ""
        let platform = UIDevice.current.userInterfaceIdiom == .pad ? "iPad" : "iPhone"
    }

    private struct Diagnostics: Encodable {
        let server: String
        let lastError: String
        let failBarVisible: Bool
    }

    /// Has to follow every change of the server, the settings and the fail bar: tells the page and prepares the scripts for the next one.
    private func update() {
        UIApplication.shared.isIdleTimerDisabled = store.keepScreenOn || isGameMode

        let settings = Self.json(Settings(server: store.server, saved: store.saved, keepScreenOn: store.keepScreenOn,
                                          ignoreSslErrors: store.ignoreSslErrors))
        let diagnostics = Self.json(Diagnostics(server: store.server, lastError: lastError, failBarVisible: failure != nil))
        webView.evaluateJavaScript("window.__trAppState && window.__trAppState(\(settings), \(diagnostics))", completionHandler: nil)

        let language = Bundle.main.preferredLocalizations.first ?? "en"
        let viewerTexts = language == "ko" ? Self.resource("viewer-ko.json") : nil
        let bridge = (Self.resource("bridge.js") ?? "")
            + "({ lang: \(Self.json(language)), viewerTexts: \(viewerTexts ?? "{}"), settings: \(settings), diagnostics: \(diagnostics) });"

        let controller = webView.configuration.userContentController
        controller.removeAllUserScripts()
        controller.addUserScript(script(bridge, .atDocumentStart))
        for source in Self.scripts.compactMap(Self.resource) {
            controller.addUserScript(script(source, .atDocumentEnd))
        }
    }

    /// Only the page of the chosen server gets the script, no other one that a link or a redirect may lead to.
    private func script(_ source: String, _ time: WKUserScriptInjectionTime) -> WKUserScript {
        WKUserScript(source: "if (location.origin === new URL(\(Self.json(store.server))).origin) {\n\(source)\n}",
                     injectionTime: time, forMainFrameOnly: true, in: .page)
    }

    private static func resource(_ name: String) -> String? {
        Bundle.main.url(forResource: name, withExtension: nil).flatMap { try? String(contentsOf: $0, encoding: .utf8) }
    }

    private static func json(_ value: some Encodable) -> String {
        (try? JSONEncoder().encode(value)).map { String(decoding: $0, as: UTF8.self) } ?? "null"
    }
}

// MARK: - Calls of window.TailRemoteApp, see bridge.js

extension Viewer: WKScriptMessageHandler {

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.frameInfo.isMainFrame, isServer(message.frameInfo.securityOrigin),
              let call = message.body as? [Any], let method = call.first as? String else { return }
        let first = call.dropFirst().first
        switch (method, first as? String) {
        case ("setServer", let address?): connect(address)
        case ("forgetServer", let address?): store.forget(address)
        case ("setSetting", let key?): setSetting(key, on: ["1", "true"].contains(call.last as? String))
        case ("toast", let message?): toast = message
        case ("openUrl", let address?): openOutside(address)
        case ("reload", _): reload()
        case ("scanQr", _): isScanning = true
        case ("home", _): return goHome()
        case ("gameMode", _): isGameMode = first as? Bool == true
        case ("installed", _):
            isReady = true
            failure = nil
        default: return
        }
        update()
    }

    private func setSetting(_ key: String, on: Bool) {
        switch key {
        case "keepScreenOn": store.keepScreenOn = on
        case "ignoreSslErrors": store.ignoreSslErrors = on
        default: break
        }
    }
}

// MARK: - Loading

extension Viewer: WKNavigationDelegate {

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction) async -> WKNavigationActionPolicy {
        if action.shouldPerformDownload { return .download }
        // frames in the page may show what they want; new windows are handled by createWebViewWith
        guard action.targetFrame?.isMainFrame == true, let address = action.request.url?.absoluteString,
              address != "about:blank", Address.origin(of: address) != serverOrigin else { return .allow }
        openOutside(address)
        return .cancel
    }

    func webView(_ webView: WKWebView, decidePolicyFor response: WKNavigationResponse) async -> WKNavigationResponsePolicy {
        guard let http = response.response as? HTTPURLResponse else { return .allow }
        let disposition = http.value(forHTTPHeaderField: "Content-Disposition") ?? ""
        if !response.canShowMIMEType || disposition.lowercased().hasPrefix("attachment") { return .download }
        if response.isForMainFrame, http.statusCode >= 400 {
            let code = http.statusCode
            fail(text("fail_http", code, text(code == 401 || code == 403 ? "fail_http_token" : "fail_http_address")),
                 log: "HTTP \(code) — \(store.server)")
        }
        return .allow
    }

    func webView(_ webView: WKWebView, didCommit navigation: WKNavigation!) {
        isReady = false
        isGameMode = false
        update()
    }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: any Error) {
        loadFailed(error as NSError)
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: any Error) {
        loadFailed(error as NSError)
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        lastError = "web content process ended"
        reload()
    }

    private func loadFailed(_ error: NSError) {
        switch (error.domain, error.code) {
        case (NSURLErrorDomain, NSURLErrorCancelled), ("WebKitErrorDomain", 102):
            return                      // replaced by the next load, opened outside or turned into a download
        case (NSURLErrorDomain, NSURLErrorServerCertificateNotYetValid...NSURLErrorServerCertificateHasBadDate):
            certificateRefused()
        default:
            let details = error.localizedDescription
            fail(text("fail_load", error.code, details, store.server), log: "load error \(error.code): \(details) — \(store.server)")
        }
        // WebKit keeps the page from before, which may be connected to another server
        webView.loadHTMLString("", baseURL: nil)
    }

    // MARK: Certificates

    /// A certificate that the user has trusted is accepted. Everything else is up to the system: if it refuses, the load fails.
    func webView(_ webView: WKWebView, respondTo challenge: URLAuthenticationChallenge) async
        -> (URLSession.AuthChallengeDisposition, URLCredential?) {
        let space = challenge.protectionSpace
        guard let trust = space.serverTrust, Address.origin("https", space.host, space.port) == serverOrigin,
              let certificate = (SecTrustCopyCertificateChain(trust) as? [SecCertificate])?.first
        else { return (.performDefaultHandling, nil) }
        let fingerprint = Address.fingerprint(SecCertificateCopyData(certificate) as Data)
        if store.trust(fingerprint, for: serverOrigin) == .trusted { return (.useCredential, URLCredential(trust: trust)) }
        unknownCertificate = fingerprint
        return (.performDefaultHandling, nil)
    }

    private func certificateRefused() {
        let host = Address.host(of: store.server)
        let fingerprint = unknownCertificate ?? ""
        switch store.trust(fingerprint, for: serverOrigin) {
        case .notAllowed, .trusted:
            fail(text("ssl_not_enabled"), log: "SSL: \(store.server)")
        case .changed:
            fail(text("ssl_changed", host), newFingerprint: fingerprint, log: text("diag_ssl_changed", store.server))
        case .unknown:
            Task {
                if await ask(text("ssl_dialog_title"), text("ssl_dialog_message", host, fingerprint),
                             confirm: text("ssl_trust"), cancel: text("ssl_cancel")) != nil {
                    trust(fingerprint)
                } else {
                    fail(text("ssl_rejected"), log: text("diag_ssl_rejected", host))
                }
            }
        }
    }
}

// MARK: - Dialogs, new windows, camera and microphone

extension Viewer: WKUIDelegate {

    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration, for action: WKNavigationAction,
                 windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let address = action.request.url?.absoluteString { openOutside(address) }
        return nil
    }

    func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String,
                 initiatedByFrame frame: WKFrameInfo) async {
        _ = await ask(nil, message, confirm: text("dialog_ok"))
    }

    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String,
                 initiatedByFrame frame: WKFrameInfo) async -> Bool {
        await ask(nil, message, confirm: text("dialog_ok"), cancel: text("ssl_cancel")) != nil
    }

    func webView(_ webView: WKWebView, runJavaScriptTextInputPanelWithPrompt prompt: String, defaultText: String?,
                 initiatedByFrame frame: WKFrameInfo) async -> String? {
        await ask(nil, prompt, field: defaultText ?? "", confirm: text("dialog_ok"), cancel: text("ssl_cancel"))
    }

    func webView(_ webView: WKWebView, decideMediaCapturePermissionsFor origin: WKSecurityOrigin,
                 initiatedBy frame: WKFrameInfo, type: WKMediaCaptureType) async -> WKPermissionDecision {
        isServer(origin) ? .grant : .deny
    }

    /// Returns nil for "cancel", otherwise the text of the field, or "" without one.
    private func ask(_ title: String?, _ message: String, field: String? = nil, confirm: String, cancel: String? = nil) async -> String? {
        guard let top = await topController() else { return nil }
        return await withCheckedContinuation { answer in
            let alert = UIAlertController(title: title, message: message, preferredStyle: .alert)
            if let field { alert.addTextField { $0.text = field } }
            if let cancel {
                alert.addAction(UIAlertAction(title: cancel, style: .cancel) { _ in answer.resume(returning: nil) })
            }
            alert.addAction(UIAlertAction(title: confirm, style: .default) { [unowned alert] _ in
                answer.resume(returning: alert.textFields?.first?.text ?? "")
            })
            top.present(alert, animated: true)
        }
    }

    /// The controller that can show another one: waits for a dialog that is just coming or going. Nil if the web screen is closed.
    private func topController() async -> UIViewController? {
        while var top = webView.window?.rootViewController {
            while let next = top.presentedViewController { top = next }
            if !top.isBeingPresented, !top.isBeingDismissed { return top }
            try? await Task.sleep(for: .milliseconds(50))
        }
        return nil
    }
}

// MARK: - Downloads

extension Viewer: WKDownloadDelegate {

    private static let downloadFolder = FileManager.default.temporaryDirectory.appending(path: "downloads")

    func webView(_ webView: WKWebView, navigationAction: WKNavigationAction, didBecome download: WKDownload) {
        started(download)
    }

    func webView(_ webView: WKWebView, navigationResponse: WKNavigationResponse, didBecome download: WKDownload) {
        started(download)
    }

    private func started(_ download: WKDownload) {
        download.delegate = self
        downloads[download] = Self.downloadFolder           // its file is not known yet
    }

    func download(_ download: WKDownload, decideDestinationUsing response: URLResponse, suggestedFilename: String) async -> URL? {
        if let http = response as? HTTPURLResponse, http.statusCode >= 400 { return nil }
        // a folder for each file: two of them may have the same name
        let folder = Self.downloadFolder.appending(path: UUID().uuidString)
        try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        let file = folder.appending(path: suggestedFilename)
        downloads[download] = file
        toast = text("download_started", suggestedFilename)
        return file
    }

    func download(_ download: WKDownload, respondTo challenge: URLAuthenticationChallenge) async
        -> (URLSession.AuthChallengeDisposition, URLCredential?) {
        await webView(webView, respondTo: challenge)
    }

    func downloadDidFinish(_ download: WKDownload) {
        guard let file = downloads.removeValue(forKey: download) else { return }
        downloaded.append(file)
        shareDownloads()
    }

    func download(_ download: WKDownload, didFailWithError error: any Error, resumeData: Data?) {
        downloads[download] = nil
        toast = text("download_failed")
        shareDownloads()
    }

    /// Opens the share sheet when nothing has been on its way for a moment: files chosen together are shown together.
    private func shareDownloads() {
        sharing?.cancel()
        sharing = Task {
            try? await Task.sleep(for: .milliseconds(500))
            guard !Task.isCancelled, downloads.isEmpty, !downloaded.isEmpty, shareSheet == nil,
                  let top = await topController() else { return }
            let sheet = UIActivityViewController(activityItems: downloaded, applicationActivities: nil)
            downloaded = []
            shareSheet = sheet
            sheet.completionWithItemsHandler = { [weak self] _, _, _, _ in
                self?.shareSheet = nil
                self?.shareDownloads()              // what has arrived in the meantime
            }
            sheet.popoverPresentationController?.sourceView = webView
            sheet.popoverPresentationController?.sourceRect = CGRect(x: webView.bounds.midX, y: webView.bounds.midY, width: 0, height: 0)
            sheet.popoverPresentationController?.permittedArrowDirections = []
            top.present(sheet, animated: true)
        }
    }
}
