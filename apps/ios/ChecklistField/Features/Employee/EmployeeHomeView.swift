import SwiftUI

struct EmployeeHomeView: View {
    @Environment(AppSession.self) private var session
    @Environment(LocalizationStore.self) private var l10n

    @State private var jobs: [JobDto] = []
    @State private var isLoading = true
    @State private var errorMessage: String?

    var body: some View {
        ScrollView {
            LazyVStack(alignment: .leading, spacing: DesignTokens.Spacing.s3) {
                if session.pendingUnsyncedPhotos > 0 {
                    WarningBannerView(
                        message: "\(l10n.t("employee.photoPendingWarning")) (\(session.pendingUnsyncedPhotos))",
                        actionTitle: l10n.t("common.retry")
                    ) {
                        Task {
                            await session.runPhotoHygiene(retryUploads: true)
                            await loadJobs()
                        }
                    }
                }

                if let errorMessage {
                    WarningBannerView(message: errorMessage, iconName: "wifi.exclamationmark")
                }

                if isLoading {
                    ProgressView()
                        .frame(maxWidth: .infinity)
                        .padding(.top, DesignTokens.Spacing.s8)
                } else if jobs.isEmpty {
                    VStack(spacing: DesignTokens.Spacing.s2) {
                        Image(systemName: "checkmark.seal")
                            .font(.largeTitle)
                            .foregroundStyle(DesignTokens.Colors.adaptiveTextMuted)
                        Text(l10n.t("employee.noJobsToday"))
                            .font(.body)
                            .foregroundStyle(DesignTokens.Colors.adaptiveTextMuted)
                    }
                    .frame(maxWidth: .infinity)
                    .contentCard(padding: DesignTokens.Spacing.s6)
                } else {
                    ForEach(jobs) { job in
                        NavigationLink {
                            EmployeeJobDetailView(initialJob: job)
                        } label: {
                            employeeJobCard(job)
                        }
                        .buttonStyle(.plain)
                    }
                }
            }
            .padding(DesignTokens.Spacing.s4)
        }
        .background(DesignTokens.Colors.adaptiveCanvas.ignoresSafeArea())
        .navigationTitle(l10n.t("employee.todayJobs"))
        .toolbar {
            ToolbarItem(placement: .topBarTrailing) {
                Button {
                    Task { await loadJobs() }
                } label: {
                    Image(systemName: "arrow.clockwise")
                }
                .accessibilityLabel(l10n.t("customer.refreshNow"))
            }
        }
        .refreshable {
            await loadJobs()
        }
        .task(id: l10n.locale) {
            await loadJobs()
        }
    }

    private func employeeJobCard(_ job: JobDto) -> some View {
        let total = job.items?.count ?? 0
        let done = job.items?.filter(\.isCompleted).count ?? 0
        let progress = total > 0 ? Double(done) / Double(total) : 0

        return VStack(alignment: .leading, spacing: DesignTokens.Spacing.s2) {
            HStack {
                VStack(alignment: .leading, spacing: 2) {
                    Text(job.scheduledDate + (job.scheduledStartTime.map { " · \($0)" } ?? ""))
                        .font(.headline)
                        .foregroundStyle(DesignTokens.Colors.adaptiveTextPrimary)
                    Text("#\(job.id.prefix(8))")
                        .font(.caption.monospaced())
                        .foregroundStyle(DesignTokens.Colors.adaptiveTextMuted)
                }
                Spacer()
                JobStatusBadge(status: job.status)
            }

            if total > 0 {
                ProgressView(value: progress)
                    .tint(DesignTokens.Colors.accentPrimary)
            }

            HStack {
                Label("\(done)/\(total)", systemImage: "checklist")
                    .font(.caption.weight(.semibold))
                    .foregroundStyle(DesignTokens.Colors.adaptiveTextSecondary)
                if let est = job.estimatedMinutes, est > 0 {
                    Label("\(est) min", systemImage: "clock")
                        .font(.caption)
                        .foregroundStyle(DesignTokens.Colors.adaptiveTextMuted)
                }
                Spacer()
                Image(systemName: "chevron.right")
                    .font(.caption.weight(.semibold))
                    .foregroundStyle(DesignTokens.Colors.adaptiveTextMuted)
            }
        }
        .contentCard()
    }

    private func loadJobs() async {
        if jobs.isEmpty { isLoading = true }
        errorMessage = nil
        do {
            async let response = session.api.getMyJobsToday()
            async let hygiene: Void = session.runPhotoHygiene(retryUploads: false)
            let fetched = try await response
            await hygiene
            jobs = fetched.jobs
        } catch {
            errorMessage = error.localizedDescription
        }
        isLoading = false
    }
}
