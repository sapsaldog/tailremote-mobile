import SwiftUI
import WebKit

/// The viewer of one computer, full screen.
struct WebScreen: View {
    @Bindable var viewer: Viewer
    @State private var showsHomeButton = false

    var body: some View {
        WebView(view: viewer.webView)
            .ignoresSafeArea()
            .background(Color.background)
            .overlay(alignment: .topLeading) {
                if showsHomeButton, viewer.failure == nil { homeButton }
            }
            .overlay(alignment: .top) {
                if let failure = viewer.failure { failBar(failure) }
            }
            .toast($viewer.toast)
            .statusBarHidden()
            // The first swipe from an edge belongs to the game, the second one to iOS. Hiding the home indicator
            // as well (persistentSystemOverlays) would bring back the swipe that leaves the app at once.
            .defersSystemGestures(on: viewer.isGameMode ? .all : [])
            .fullScreenCover(isPresented: $viewer.isScanning) {
                ScanView(toast: $viewer.toast, found: viewer.scanned)
            }
            .onAppear(perform: viewer.start)
            // The settings tab in the page has a button that leads home. Until it is there, or if it never
            // comes, this one is the way out: iPhones have no Back button.
            .task(id: viewer.isReady) {
                showsHomeButton = false
                guard !viewer.isReady else { return }
                try? await Task.sleep(for: .seconds(1))
                showsHomeButton = !Task.isCancelled
            }
    }

    private var homeButton: some View {
        Button(action: viewer.goHome) {
            HStack(spacing: 8) {
                Image(systemName: "chevron.left")
                Text("devices_title")
                ProgressView().controlSize(.small).tint(.ink)
            }
            .font(.footnote.weight(.semibold))
            .foregroundStyle(.ink)
            .padding(.horizontal, 14)
            .frame(minHeight: 44)
            .background(.surface, in: .capsule)
            .overlay { Capsule().strokeBorder(.outline) }
        }
        .padding(12)
    }

    private func failBar(_ failure: Viewer.Failure) -> some View {
        VStack(alignment: .trailing, spacing: 8) {
            Text(failure.message)
                .font(.footnote)
                .foregroundStyle(.ink)
                .frame(maxWidth: .infinity, alignment: .leading)
            ViewThatFits {
                HStack(spacing: 8) { failButtons(failure) }
                VStack(alignment: .trailing, spacing: 8) { failButtons(failure) }
            }
            .buttonStyle(.bordered)
            .font(.footnote)
            .tint(.ink)
        }
        .padding(12)
        .frame(maxWidth: 640)
        .background(Color(rgb: 0x1C1C22), in: .rect(cornerRadius: 12))
        .overlay { RoundedRectangle(cornerRadius: 12).strokeBorder(.outline) }
        .padding(.horizontal, 10)
        .padding(.top, 52)              // the settings button of the page stays free
    }

    @ViewBuilder private func failButtons(_ failure: Viewer.Failure) -> some View {
        if let fingerprint = failure.newFingerprint {
            Button("fail_trust") { viewer.trust(fingerprint) }
        }
        Button("fail_retry", action: viewer.reload)
        Button("fail_browser", action: viewer.openInBrowser)
        Button("fail_change_server", action: viewer.goHome)
    }
}

private struct WebView: UIViewRepresentable {
    let view: WKWebView

    func makeUIView(context: Context) -> WKWebView { view }
    func updateUIView(_ view: WKWebView, context: Context) {}
}
