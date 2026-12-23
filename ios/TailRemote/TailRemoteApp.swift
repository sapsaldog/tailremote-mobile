import SwiftUI

@main
struct TailRemoteApp: App {
    @State private var store = Store()
    @State private var viewer: Viewer?

    var body: some Scene {
        WindowGroup {
            Group {
                if let viewer {
                    WebScreen(viewer: viewer)
                } else {
                    HomeView(store: store, open: open)
                }
            }
            .preferredColorScheme(.dark)
        }
    }

    private func open(_ address: String) {
        viewer = Viewer(address: address, store: store) {
            viewer?.close()
            viewer = nil
        }
    }
}
