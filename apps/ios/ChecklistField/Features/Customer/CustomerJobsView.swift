import SwiftUI

struct CustomerJobsView: View {
    @Environment(AppSession.self) private var session
    @Environment(LocalizationStore.self) private var l10n

    @State private var jobs: [JobDto] = []
    @State private var lastRefreshed = "--:--:--"
    @State private var isLoading = true
    @State private var errorMessage: String?

    var body: some View {
        ScrollView {
            LazyVStack(alignment: .leading, spacing: DesignTokens.Spacing.s3) {
                refreshHeader

                if let errorMessage {
                    WarningBannerView(message: errorMessage, iconName: "wifi.exclamationmark")
                }

                if isLoading {
                    ProgressView()
                        .frame(maxWidth: .infinity)
                        .padding(.top, DesignTokens.Spacing.s8)
                } else if jobs.isEmpty {
                    Text(l10n.t("common.empty"))
                        .font(.body)
                        .foregroundStyle(DesignTokens.Colors.adaptiveTextMuted)
                        .frame(maxWidth: .infinity)
                        .contentCard(padding: DesignTokens.Spacing.s6)
                } else {
                    ForEach(jobs) { job in
                        NavigationLink {
                            CustomerJobDetailView(initialJob: job)
                        } label: {
                            customerJobRow(job)
                        }
                        .buttonStyle(.plain)
                    }
                }
            }
            .padding(DesignTokens.Spacing.s4)
        }
        .background(DesignTokens.Colors.adaptiveCanvas.ignoresSafeArea())
        .navigationTitle(l10n.t("customer.liveProgress"))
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
            while !Task.isCancelled {
                try? await Task.sleep(for: .seconds(20))
                if Task.isCancelled { break }
                await loadJobs()
            }
        }
    }

    private var refreshHeader: some View {
        HStack {
            GlassPillBadge(
                title: l10n.t("customer.lastRefreshed", args: ["time": lastRefreshed]),
                tone: DesignTokens.Role.customer,
                systemImage: "clock.arrow.circlepath"
            )
            Spacer()
        }
    }

    private func customerJobRow(_ job: JobDto) -> some View {
        VStack(alignment: .leading, spacing: DesignTokens.Spacing.s2) {
            HStack {
                Text(job.scheduledDate + (job.scheduledStartTime.map { " · \($0)" } ?? ""))
                    .font(.headline)
                    .foregroundStyle(DesignTokens.Colors.adaptiveTextPrimary)
                Spacer()
                JobStatusBadge(status: job.status)
            }
            HStack {
                Text("#\(job.id.prefix(8))")
                    .font(.caption.monospaced())
                    .foregroundStyle(DesignTokens.Colors.adaptiveTextMuted)
                if job.requiresSignoff && job.status == .awaitingSignoff {
                    Text("· \(l10n.t("customer.awaitingSignoff"))")
                        .font(.caption.weight(.semibold))
                        .foregroundStyle(DesignTokens.Status.awaitingSignoff.fg)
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
            let res = try await session.api.listJobs()
            jobs = res.jobs
            let date = PhotoPurgePlanner.parseISO(res.serverTimestamp) ?? Date()
            lastRefreshed = DateFormatter.localizedString(from: date, dateStyle: .none, timeStyle: .medium)
        } catch {
            errorMessage = error.localizedDescription
        }
        isLoading = false
    }
}
