import SwiftUI

struct EmployeeJobDetailView: View {
    @Environment(AppSession.self) private var session
    @Environment(LocalizationStore.self) private var l10n
    let initialJob: JobDto

    @State private var job: JobDto
    @State private var sseClient = SSEClient()
    @State private var sseState: SSEConnectionState = .connecting
    @State private var noteTarget: JobChecklistItemDto?
    @State private var photoTarget: JobChecklistItemDto?
    @State private var isCameraPresented = false
    @State private var isUploadingPhoto = false
    @State private var isUpdatingTime = false
    @State private var unsyncedCount = 0
    @State private var errorMessage: String?
    @Namespace private var dockNamespace

    init(initialJob: JobDto) {
        self.initialJob = initialJob
        self._job = State(initialValue: initialJob)
    }

    private var activeTimeEntry: TimeEntryDto? {
        guard let userId = session.user?.id else { return nil }
        return job.timeEntries?.first { $0.employeeUserId == userId && $0.stoppedAt == nil }
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: DesignTokens.Spacing.s3) {
                if unsyncedCount > 0 {
                    WarningBannerView(
                        message: "\(l10n.t("employee.photoPendingWarning")) (\(unsyncedCount))",
                        actionTitle: l10n.t("common.retry")
                    ) {
                        Task {
                            _ = await session.photoSandbox.retryUnsyncedUploads(api: session.api, jobId: job.id)
                            await refreshJob()
                        }
                    }
                }

                if let errorMessage {
                    WarningBannerView(message: errorMessage, iconName: "exclamationmark.circle.fill")
                }

                summaryCard

                GroupedChecklistView(
                    items: job.items ?? [],
                    editable: true,
                    onToggle: { item in Task { await toggleItem(item) } },
                    onAddNote: { item in noteTarget = item },
                    onAddPhoto: { item in
                        photoTarget = item
                        isCameraPresented = true
                    }
                )

                AuthenticatedPhotoStrip(
                    api: session.api,
                    jobId: job.id,
                    photos: job.photos ?? []
                )

                NotesSectionView(
                    notes: job.notes ?? [],
                    editable: true,
                    targetItemLabel: noteTarget.map { $0.translatedText ?? $0.sourceText },
                    onClearTargetItem: { noteTarget = nil },
                    onSubmitNote: { text in
                        try? await addNote(text)
                    }
                )
            }
            .padding(DesignTokens.Spacing.s4)
            .padding(.bottom, 84)
        }
        .background(DesignTokens.Colors.adaptiveCanvas.ignoresSafeArea())
        .navigationTitle("#\(job.id.prefix(8))")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .topBarTrailing) {
                liveSyncBadge
            }
        }
        .safeAreaInset(edge: .bottom) {
            floatingActionDock
        }
        .fullScreenCover(isPresented: $isCameraPresented) {
            SandboxedCameraView(
                onCaptured: { data in await handleCapturedPhoto(data) },
                onDismiss: {
                    isCameraPresented = false
                    photoTarget = nil
                }
            )
        }
        .refreshable { await refreshJob() }
        .task(id: l10n.locale) { await refreshJob() }
        .task(id: job.id) {
            await sseClient.subscribe(
                api: session.api,
                jobId: job.id,
                onEvent: { event in
                    await MainActor.run { handleSSEEvent(event) }
                },
                onStateChange: { state in
                    await MainActor.run { sseState = state }
                }
            )
        }
        .onDisappear {
            Task { await sseClient.stop() }
        }
    }

    private var summaryCard: some View {
        VStack(alignment: .leading, spacing: DesignTokens.Spacing.s2) {
            HStack {
                JobStatusBadge(status: job.status)
                Spacer()
                if let est = job.estimatedMinutes, est > 0 {
                    Text("\(l10n.t("opsLead.estimatedTime")): \(est) min")
                        .font(.caption.weight(.semibold))
                        .foregroundStyle(DesignTokens.Colors.adaptiveTextSecondary)
                }
            }
            Text("\(l10n.t("customer.exceptionPhotos")): \(job.photos?.count ?? 0) · \(l10n.t("employee.photoImmutableHint"))")
                .font(.caption)
                .foregroundStyle(DesignTokens.Colors.adaptiveTextMuted)
        }
        .contentCard()
    }

    private var liveSyncBadge: some View {
        let isConnected = (sseState == .connected)
        return GlassPillBadge(
            title: isConnected ? l10n.t("employee.peerLiveConnected") : l10n.t("employee.peerReconnecting"),
            tone: isConnected ? DesignTokens.Status.completed : DesignTokens.Status.warning,
            systemImage: isConnected ? "dot.radiowaves.left.and.right" : "wifi.exclamationmark"
        )
    }

    private var floatingActionDock: some View {
        GlassActionDock {
            Button {
                Task { await handleTimeAction(activeTimeEntry == nil ? "start" : "stop") }
            } label: {
                HStack(spacing: DesignTokens.Spacing.s2) {
                    if isUpdatingTime {
                        ProgressView().tint(DesignTokens.Colors.textInverse)
                    } else {
                        Image(systemName: activeTimeEntry == nil ? "play.fill" : "stop.fill")
                    }
                    Text(activeTimeEntry == nil ? l10n.t("employee.startJob") : l10n.t("employee.stopJob"))
                        .fontWeight(.semibold)
                }
                .frame(maxWidth: .infinity, minHeight: DesignTokens.TouchTargets.iosMin)
            }
            .buttonStyle(.glassProminent)
            .tint(activeTimeEntry == nil ? DesignTokens.Colors.accentPrimary : DesignTokens.Status.warning.solid)
            .disabled(isUpdatingTime)
            .glassEffectID("timeAction", in: dockNamespace)

            Button {
                photoTarget = nil
                isCameraPresented = true
            } label: {
                HStack(spacing: DesignTokens.Spacing.s1) {
                    if isUploadingPhoto {
                        ProgressView()
                    } else {
                        Image(systemName: "camera.fill")
                    }
                    Text(isUploadingPhoto ? l10n.t("employee.photoUploading") : l10n.t("employee.addPhoto"))
                        .font(.subheadline.weight(.semibold))
                        .lineLimit(1)
                }
                .frame(minHeight: DesignTokens.TouchTargets.iosMin)
            }
            .buttonStyle(.glass)
            .glassEffectID("photoAction", in: dockNamespace)
        }
        .padding(.bottom, DesignTokens.Spacing.s1)
    }

    private func refreshJob() async {
        do {
            let detail = try await session.api.getJobDetail(jobId: initialJob.id)
            job = detail.job
            unsyncedCount = await session.photoSandbox.unsyncedPhotos(for: initialJob.id).count
        } catch {
            errorMessage = error.localizedDescription
        }
    }

    private func handleSSEEvent(_ event: JobSseEvent) {
        switch event {
        case .heartbeat:
            break
        case .itemToggled(_, let item, _, _):
            if let idx = job.items?.firstIndex(where: { $0.id == item.id }) {
                job.items?[idx].isCompleted = item.isCompleted
                job.items?[idx].completedByUserId = item.completedByUserId
                job.items?[idx].completedAt = item.completedAt
                job.items?[idx].version = item.version
            }
        case .jobStatusChanged(_, let status, _):
            job.status = status
        case .noteAdded, .photoAdded, .timeEntryUpdated:
            Task { await refreshJob() }
        }
    }

    private func toggleItem(_ item: JobChecklistItemDto) async {
        let nextCompleted = !item.isCompleted
        if let idx = job.items?.firstIndex(where: { $0.id == item.id }) {
            job.items?[idx].isCompleted = nextCompleted
        }
        do {
            try await session.api.toggleChecklistItem(jobId: job.id, itemId: item.id, isCompleted: nextCompleted)
        } catch {
            if let idx = job.items?.firstIndex(where: { $0.id == item.id }) {
                job.items?[idx].isCompleted = !nextCompleted
            }
            errorMessage = error.localizedDescription
        }
    }

    private func handleTimeAction(_ action: String) async {
        isUpdatingTime = true
        defer { isUpdatingTime = false }
        do {
            _ = try await session.api.recordTimeAction(jobId: job.id, action: action)
            await refreshJob()
        } catch {
            errorMessage = error.localizedDescription
        }
    }

    private func addNote(_ text: String) async throws {
        _ = try await session.api.addJobNote(
            jobId: job.id,
            payload: CreateJobNoteRequest(
                jobChecklistItemId: noteTarget?.id,
                sourceLanguage: l10n.locale,
                originalText: text
            )
        )
        noteTarget = nil
        await refreshJob()
    }

    private func handleCapturedPhoto(_ data: Data) async {
        isUploadingPhoto = true
        defer { isUploadingPhoto = false }
        do {
            let entry = try await session.photoSandbox.savePhoto(
                rawData: data,
                jobId: job.id,
                jobChecklistItemId: photoTarget?.id
            )
            let url = try await session.photoSandbox.fileURL(for: entry)
            do {
                _ = try await session.api.uploadJobPhoto(
                    jobId: job.id,
                    fileURL: url,
                    jobChecklistItemId: entry.jobChecklistItemId
                )
                try await session.photoSandbox.markSynced(photoId: entry.photoId)
            } catch {
                // Remains unsynced in sandbox; warning banner alerts the employee
            }
            await refreshJob()
        } catch {
            errorMessage = error.localizedDescription
        }
    }
}
