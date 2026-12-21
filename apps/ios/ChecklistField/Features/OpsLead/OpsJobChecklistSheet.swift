import SwiftUI

struct OpsJobChecklistSheet: View {
    @Environment(AppSession.self) private var session
    @Environment(LocalizationStore.self) private var l10n
    @Environment(\.dismiss) private var dismiss
    let jobId: String

    @State private var job: JobDto?
    @State private var isLoading = true
    @State private var errorMessage: String?

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: DesignTokens.Spacing.s3) {
                    if isLoading {
                        ProgressView()
                            .frame(maxWidth: .infinity)
                            .padding(.top, DesignTokens.Spacing.s8)
                    } else if let errorMessage {
                        WarningBannerView(message: errorMessage, iconName: "exclamationmark.circle.fill")
                    } else if let job {
                        VStack(alignment: .leading, spacing: DesignTokens.Spacing.s2) {
                            HStack {
                                JobStatusBadge(status: job.status)
                                if ChecklistGrouping.isJobOverdue(job) {
                                    OverdueBadge()
                                }
                                Spacer()
                                if let est = job.estimatedMinutes, est > 0 {
                                    Text("\(est) min")
                                        .font(.subheadline.weight(.semibold))
                                        .foregroundStyle(DesignTokens.Colors.adaptiveTextSecondary)
                                }
                            }
                            if let assignments = job.assignments, !assignments.isEmpty {
                                let crewNames = assignments.compactMap(\.employeeDisplayName).joined(separator: ", ")
                                if !crewNames.isEmpty {
                                    Text("\(l10n.t("opsLead.assignCrew")): \(crewNames)")
                                        .font(.caption)
                                        .foregroundStyle(DesignTokens.Colors.adaptiveTextSecondary)
                                }
                            }
                            if let snapshot = job.priceSnapshot {
                                Text("\(l10n.t("pricing.customerPayable")): \(ChecklistGrouping.formatSekFromOre(snapshot.customerPayableOre))")
                                    .font(.subheadline.weight(.bold))
                                    .foregroundStyle(DesignTokens.Status.completed.fg)
                            }
                        }
                        .contentCard()

                        GroupedChecklistView(items: job.items ?? [], editable: false)

                        AuthenticatedPhotoStrip(api: session.api, jobId: job.id, photos: job.photos ?? [])

                        NotesSectionView(notes: job.notes ?? [], editable: false)
                    }
                }
                .padding(DesignTokens.Spacing.s4)
            }
            .background(DesignTokens.Colors.adaptiveCanvas.ignoresSafeArea())
            .navigationTitle("#\(jobId.prefix(8))")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Button(l10n.t("common.close")) {
                        dismiss()
                    }
                    .buttonStyle(.glass)
                }
            }
            .task(id: jobId) {
                do {
                    let res = try await session.api.getJobDetail(jobId: jobId)
                    job = res.job
                } catch {
                    errorMessage = error.localizedDescription
                }
                isLoading = false
            }
        }
    }
}
