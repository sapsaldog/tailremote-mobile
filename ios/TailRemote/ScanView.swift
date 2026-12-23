@preconcurrency import AVFoundation
import SwiftUI

/// Reads a QR code with the camera and hands over its text.
struct ScanView: View {
    /// Belongs to the screen below, which is visible again when there is something to say.
    @Binding var toast: String?
    let found: (String) -> Void

    @State private var camera = Camera()
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        VStack(spacing: 6) {
            Text("scan_title").font(.subheadline)
            Text("scan_focus_hint").font(.caption).foregroundStyle(.faint)
            CameraPreview(view: camera.preview)
                .onTapGesture(perform: camera.focus)
                .padding(.vertical, 10)
            HStack(spacing: 10) {
                if camera.hasTorch { Button("scan_torch", action: camera.toggleTorch) }
                Button("scan_switch", action: camera.switchSide)
                Button("scan_cancel") { dismiss() }
            }
            .buttonStyle(.bordered)
            .controlSize(.large)
            .font(.subheadline)
        }
        .multilineTextAlignment(.center)
        .foregroundStyle(.ink)
        .tint(.ink)
        .padding(.vertical, 12)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(.black)
        .statusBarHidden()
        .task {
            guard await camera.start() else {
                toast = text("scan_fail")
                return dismiss()
            }
        }
        .onChange(of: camera.code) { _, code in
            guard let code else { return }
            found(code)
            dismiss()
        }
        .onDisappear(perform: camera.stop)
    }
}

@Observable
final class Camera: NSObject, AVCaptureMetadataOutputObjectsDelegate {

    final class Preview: UIView {
        override static var layerClass: AnyClass { AVCaptureVideoPreviewLayer.self }
        var camera: AVCaptureVideoPreviewLayer { layer as! AVCaptureVideoPreviewLayer }
    }

    private(set) var code: String?
    private(set) var hasTorch = false

    @ObservationIgnored let preview = Preview()
    @ObservationIgnored private let session = AVCaptureSession()
    @ObservationIgnored private let queue = DispatchQueue(label: "camera")      // starting takes a moment
    @ObservationIgnored private var device: AVCaptureDevice?
    @ObservationIgnored private var rotation: AVCaptureDevice.RotationCoordinator?
    @ObservationIgnored private var rotationObserver: NSKeyValueObservation?

    /// False without a camera or the permission to use it.
    func start() async -> Bool {
        guard await AVCaptureDevice.requestAccess(for: .video), use(.back) || use(.front) else { return false }
        let output = AVCaptureMetadataOutput()
        guard session.canAddOutput(output) else { return false }
        session.addOutput(output)
        guard output.availableMetadataObjectTypes.contains(.qr) else { return false }
        output.setMetadataObjectsDelegate(self, queue: .main)
        output.metadataObjectTypes = [.qr]
        preview.camera.videoGravity = .resizeAspectFill
        queue.async { [session] in session.startRunning() }
        return true
    }

    func stop() {
        queue.async { [session] in session.stopRunning() }
    }

    private func use(_ side: AVCaptureDevice.Position) -> Bool {
        guard let device = AVCaptureDevice.default(.builtInWideAngleCamera, for: .video, position: side),
              let input = try? AVCaptureDeviceInput(device: device) else { return false }
        session.beginConfiguration()
        session.inputs.forEach(session.removeInput)
        if session.canAddInput(input) { session.addInput(input) }
        session.commitConfiguration()
        self.device = device
        hasTorch = device.hasTorch

        preview.camera.session = session
        let rotation = AVCaptureDevice.RotationCoordinator(device: device, previewLayer: preview.camera)
        self.rotation = rotation
        rotationObserver = rotation.observe(\.videoRotationAngleForHorizonLevelPreview, options: [.initial, .new]) { [preview] rotation, _ in
            let angle = rotation.videoRotationAngleForHorizonLevelPreview
            MainActor.assumeIsolated { preview.camera.connection?.videoRotationAngle = angle }
        }
        return true
    }

    func switchSide() {
        _ = use(device?.position == .back ? .front : .back)
    }

    func toggleTorch() {
        configure { $0.torchMode = $0.torchMode == .on ? .off : .on }
    }

    func focus(at point: CGPoint) {
        let point = preview.camera.captureDevicePointConverted(fromLayerPoint: point)
        configure { device in
            guard device.isFocusPointOfInterestSupported, device.isFocusModeSupported(.continuousAutoFocus) else { return }
            device.focusPointOfInterest = point
            device.focusMode = .continuousAutoFocus
        }
    }

    private func configure(_ change: (AVCaptureDevice) -> Void) {
        guard let device, (try? device.lockForConfiguration()) != nil else { return }
        change(device)
        device.unlockForConfiguration()
    }

    func metadataOutput(_ output: AVCaptureMetadataOutput, didOutput objects: [AVMetadataObject], from connection: AVCaptureConnection) {
        guard code == nil, let text = (objects.first as? AVMetadataMachineReadableCodeObject)?.stringValue, !text.isEmpty else { return }
        code = text
    }
}

private struct CameraPreview: UIViewRepresentable {
    let view: Camera.Preview

    func makeUIView(context: Context) -> Camera.Preview { view }
    func updateUIView(_ view: Camera.Preview, context: Context) {}
}
