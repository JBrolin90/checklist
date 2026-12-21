import SwiftUI

struct CustomerJobDetailView: View {
    @Environment(AppSession.self) private var session
    @Environment(LocalizationStore.self) private var l10n
    let initialJob: JobDto

    @State private var job: JobDto
    @State private var lastRefreshed = "--:--:--"
    @State private var isSigningOff = false
    @State private var errorMessage: String?

    init(initialJob: JobDto) {
        self.initialJob = initialJob
        self._job = State(initialValue: initialJob)
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: DesignTokens.Spacing.s3) {
                HStack {
                    GlassPillBadge(
                        title: l10n.t("customer.lastRefreshed", args: ["time": lastRefreshed]),
                        tone: DesignTokens.Role.customer,
                        systemImage: "clock.arrow.circlepath"
                    )
                    Spacer()
                }

                if let errorMessage {
                    WarningBannerView(message: errorMessage, iconName: "exclamationmark.circle.fill")
                }

                summaryCard

                if job.requiresSignoff {
                    signOffCard
                }

                GroupedChecklistView(
                    items: job.items ?? [],
                    editable: false
                )

                AuthenticatedPhotoStrip(
                    api: session.api,
                    jobId: job.id,
                    photos: job.photos ?? []
                )

                NotesSectionView(
                    notes: job.notes ?? [],
                    editable: false
                )
            }
            .padding(DesignTokens.Spacing.s4)
        }
        .background(DesignTokens.Colors.adaptiveCanvas.ignoresSafeArea())
        .navigationTitle(job.scheduledDate)
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .topBarTrailing) {
                Button {
                    Task { await refreshDetail() }
                } label: {
                    Image(systemName: "arrow.clockwise")
                }
                .accessibilityLabel(l10n.t("customer.refreshNow"))
            }
        }
        .refreshable {
            await refreshDetail()
        }
        .task(id: l10n.locale) {
            await refreshDetail()
            while !Task.isCancelled {
                try? await Task.sleep(for: .seconds(20))
                if Task.isCancelled { break }
                await refreshDetail()
            }
        }
    }

    private var summaryCard: some View {
        VStack(alignment: .leading, spacing: DesignTokens.Spacing.s2) {
            HStack {
                Text("#\(job.id.prefix(8))")
                    .font(.headline.monospaced())
                    .foregroundStyle(DesignTokens.Colors.adaptiveTextPrimary)
                Spacer()
                JobStatusBadge(status: job.status)
            }

            let estText = (job.estimatedMinutes ?? 0) > 0
                ? "\(l10n.t("opsLead.estimatedTime")): \(job.estimatedMinutes ?? 0) min · "
                : ""
            Text("\(estText)\(l10n.t("customer.exceptionPhotos")): \(job.photos?.count ?? 0)")
                .font(.subheadline)
                .foregroundStyle(DesignTokens.Colors.adaptiveTextSecondary)

            if let snapshot = job.priceSnapshot {
                Divider()
                HStack {
                    Text(l10n.t("pricing.customerPayable"))
                        .font(.subheadline.weight(.semibold))
                        .foregroundStyle(DesignTokens.Colors.adaptiveTextPrimary)
                    Spacer()
                    Text(ChecklistGrouping.formatSekFromOre(snapshot.customerPayableOre))
                        .font(.subheadline.weight(.bold))
                        .foregroundStyle(DesignTokens.Status.completed.fg)
                }
                if snapshot.isRutEligible {
                    HStack {
                        Text(l10n.t("pricing.rutDiscount"))
                            .font(.caption)
                            .foregroundStyle(DesignTokens.Colors.adaptiveTextMuted)
                        Spacer()
                        Text("-\(ChecklistGrouping.formatSekFromOre(snapshot.rutDiscountOre))")
                            .font(.caption.weight(.semibold))
                            .foregroundStyle(DesignTokens.Colors.adaptiveTextSecondary)
                    }
                }
            }
        }
        .contentCard()
    }

    @ViewBuilder
    private var signOffCard: some View {
        if let signedOffAt = job.signedOffAt {
            let formattedTime = PhotoPurgePlanner.parseISO(signedOffAt)
                .map { DateFormatter.localizedString(from: $0, dateStyle: .short, timeStyle: .short) }
                ?? signedOffAt
            HStack(spacing: DesignTokens.Spacing.s2) {
                Image(systemName: "checkmark.seal.fill")
                    .foregroundStyle(DesignTokens.Status.completed.solid)
                Text(l10n.t("customer.signedOffAt", args: ["time": formattedTime]))
                    .font(.subheadline.weight(.semibold))
                    .foregroundStyle(DesignTokens.Status.completed.fg)
            }
            .contentCard()
        } else {
            VStack(alignment: .leading, spacing: DesignTokens.Spacing.s3) {
                Text(l10n.t("customer.signOffTitle"))
                    .font(.headline)
                    .foregroundStyle(DesignTokens.Status.awaitingSignoff.fg)
                Text(l10n.t("customer.signOffConfirm"))
                    .font(.subheadline)
                    .foregroundStyle(DesignTokens.Status.awaitingSignoff.fg)
                Button {
                    Task { await signOff() }
                } label: {
                    HStack {
                        if isSigningOff {
                            ProgressView().tint(DesignTokens.Colors.textInverse)
                        }
                        Text(l10n.t("customer.signOffButton"))
                            .fontWeight(.semibold)
                    }
                    .frame(maxWidth: .infinity, minHeight: DesignTokens.TouchTargets.iosMin)
                }
                .buttonStyle(.glassProminent)
                .tint(DesignTokens.Colors.accentPrimary)
                .disabled(isSigningOff)
            }
            .padding(DesignTokens.Spacing.s4)
            .background(
                RoundedRectangle(cornerRadius: DesignTokens.Radii.lg, style: .continuous)
                    .fill(DesignTokens.Status.awaitingSignoff.bg)
            )
            .overlay(
                RoundedRectangle(cornerRadius: DesignTokens.Radii.lg, style: .continuous)
                    .strokeBorder(DesignTokens.Status.awaitingSignoff.border, lineWidth: 1)
            )
        }
    }

    private func refreshDetail() async {
        do {
            let detail = try await session.api.getJobDetail(jobId: initialJob.id)
            job = detail.job
            lastRefreshed = DateFormatter.localizedString(from: Date(), dateStyle: .none, timeStyle: .medium)
        } catch {
            errorMessage = error.localizedDescription
        }
    }

    private func signOff() async {
        isSigningOff = true
        defer { isSigningOff = false }
        do {
            let res = try await session.api.signOffJob(jobId: job.id)
            job = res.job
            await refreshDetail()
        } catch {
            errorMessage = error.localizedDescription
        }
    }
}
