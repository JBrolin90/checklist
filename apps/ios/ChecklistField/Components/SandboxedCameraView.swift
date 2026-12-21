import AVFoundation
import SwiftUI

/// Captures exception photos straight from the back camera into in-memory JPEG Data
/// so images are written only to the app's private sandbox (never the personal gallery).
struct SandboxedCameraView: View {
    @Environment(LocalizationStore.self) private var l10n
    let onCaptured: (Data) async -> Void
    let onDismiss: () -> Void

    @State private var authStatus = AVCaptureDevice.authorizationStatus(for: .video)
    @State private var captureTrigger = 0
    @State private var isCapturing = false

    var body: some View {
        ZStack {
            DesignTokens.Colors.textPrimary.ignoresSafeArea()

            if authStatus == .authorized {
                CameraPreviewRepresentable(captureTrigger: captureTrigger) { data in
                    guard let data else {
                        isCapturing = false
                        return
                    }
                    Task {
                        await onCaptured(data)
                        isCapturing = false
                        onDismiss()
                    }
                }
                .ignoresSafeArea()
            } else {
                VStack(spacing: DesignTokens.Spacing.s4) {
                    Image(systemName: "camera.fill")
                        .font(.largeTitle)
                        .foregroundStyle(DesignTokens.Colors.textInverse)
                    Text(l10n.t("employee.photoImmutableHint"))
                        .font(.body)
                        .foregroundStyle(DesignTokens.Colors.textInverse)
                        .multilineTextAlignment(.center)
                    Button(l10n.t("common.confirm")) {
                        Task {
                            let granted = await AVCaptureDevice.requestAccess(for: .video)
                            authStatus = granted ? .authorized : .denied
                        }
                    }
                    .buttonStyle(.glassProminent)
                    .tint(DesignTokens.Colors.accentPrimary)
                }
                .padding(DesignTokens.Spacing.s6)
            }

            VStack {
                HStack {
                    Text(l10n.t("employee.addPhoto"))
                        .font(.headline)
                        .foregroundStyle(DesignTokens.Colors.textInverse)
                    Spacer()
                    Button(action: onDismiss) {
                        Image(systemName: "xmark")
                            .font(.headline)
                            .frame(width: 44, height: 44)
                    }
                    .glassEffect(.regular.interactive(), in: .circle)
                    .foregroundStyle(DesignTokens.Colors.textInverse)
                }
                .padding(DesignTokens.Spacing.s4)

                Spacer()

                if authStatus == .authorized {
                    VStack(spacing: DesignTokens.Spacing.s3) {
                        Text(l10n.t("employee.photoImmutableHint"))
                            .font(.caption)
                            .foregroundStyle(DesignTokens.Colors.textInverse.opacity(0.9))
                        GlassEffectContainer(spacing: DesignTokens.Spacing.s4) {
                            Button {
                                guard !isCapturing else { return }
                                isCapturing = true
                                captureTrigger += 1
                            } label: {
                                Group {
                                    if isCapturing {
                                        ProgressView().tint(DesignTokens.Colors.textInverse)
                                    } else {
                                        Circle()
                                            .fill(DesignTokens.Colors.textInverse)
                                            .frame(width: 56, height: 56)
                                    }
                                }
                                .frame(width: 72, height: 72)
                            }
                            .glassEffect(.regular.interactive(), in: .circle)
                            .disabled(isCapturing)
                            .accessibilityLabel(l10n.t("employee.addPhoto"))
                        }
                    }
                    .padding(.bottom, DesignTokens.Spacing.s8)
                }
            }
        }
        .task {
            if authStatus == .notDetermined {
                let granted = await AVCaptureDevice.requestAccess(for: .video)
                authStatus = granted ? .authorized : .denied
            }
        }
    }
}

private struct CameraPreviewRepresentable: UIViewControllerRepresentable {
    let captureTrigger: Int
    let onPhotoData: (Data?) -> Void

    func makeUIViewController(context: Context) -> CameraSessionController {
        CameraSessionController(onPhotoData: onPhotoData)
    }

    func updateUIViewController(_ uiViewController: CameraSessionController, context: Context) {
        uiViewController.onPhotoData = onPhotoData
        if captureTrigger > uiViewController.lastHandledTrigger {
            uiViewController.lastHandledTrigger = captureTrigger
            uiViewController.capturePhoto()
        }
    }
}

private final class CameraSessionController: UIViewController, AVCapturePhotoCaptureDelegate {
    var onPhotoData: (Data?) -> Void
    var lastHandledTrigger = 0
    private let sessionQueue = DispatchQueue(label: "com.checklist.field.camera", qos: .userInitiated)
    private let sessionBox = CameraSessionBox()
    private let output = AVCapturePhotoOutput()
    private var previewLayer: AVCaptureVideoPreviewLayer?

    init(onPhotoData: @escaping (Data?) -> Void) {
        self.onPhotoData = onPhotoData
        super.init(nibName: nil, bundle: nil)
    }

    @available(*, unavailable)
    required init?(coder: NSCoder) { fatalError("init(coder:) has not been implemented") }

    override func viewDidLoad() {
        super.viewDidLoad()
        let session = sessionBox.session
        session.sessionPreset = .photo
        guard let device = AVCaptureDevice.default(.builtInWideAngleCamera, for: .video, position: .back),
              let input = try? AVCaptureDeviceInput(device: device),
              session.canAddInput(input),
              session.canAddOutput(output)
        else { return }

        session.addInput(input)
        session.addOutput(output)
        let layer = AVCaptureVideoPreviewLayer(session: session)
        layer.videoGravity = .resizeAspectFill
        layer.frame = view.bounds
        view.layer.addSublayer(layer)
        previewLayer = layer
        let box = sessionBox
        sessionQueue.async {
            box.session.startRunning()
        }
    }

    override func viewDidLayoutSubviews() {
        super.viewDidLayoutSubviews()
        previewLayer?.frame = view.bounds
    }

    override func viewWillDisappear(_ animated: Bool) {
        super.viewWillDisappear(animated)
        let box = sessionBox
        sessionQueue.async {
            box.session.stopRunning()
        }
    }

    func capturePhoto() {
        output.capturePhoto(with: AVCapturePhotoSettings(), delegate: self)
    }

    nonisolated func photoOutput(
        _ output: AVCapturePhotoOutput,
        didFinishProcessingPhoto photo: AVCapturePhoto,
        error: Error?
    ) {
        let data = error == nil ? photo.fileDataRepresentation() : nil
        Task { @MainActor [weak self] in
            self?.onPhotoData(data)
        }
    }
}

private final class CameraSessionBox: @unchecked Sendable {
    let session = AVCaptureSession()
}
