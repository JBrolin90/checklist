import SwiftUI

struct OpsLeadDashboardView: View {
    @Environment(AppSession.self) private var session
    @Environment(LocalizationStore.self) private var l10n
    let allowSysAdmin: Bool

    @State private var jobs: [JobDto] = []
    @State private var users: [UserDto] = []
    @State private var customers: [CustomerDto] = []
    @State private var sites: [SiteDto] = []
    @State private var templates: [ChecklistTemplateDto] = []
    @State private var notifications: [ApiNotification] = []
    @State private var lastRefreshed = "--:--:--"
    @State private var selectedJob: JobDto?
    @State private var errorMessage: String?

    private var activeCrewCount: Int {
        users.filter { RoleNavigation.userHasRole($0, .employee) && $0.isActive }.count
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: DesignTokens.Spacing.s4) {
                HStack {
                    GlassPillBadge(
                        title: l10n.t("customer.lastRefreshed", args: ["time": lastRefreshed]),
                        tone: DesignTokens.Role.opsLead,
                        systemImage: "clock.arrow.circlepath"
                    )
                    Spacer()
                }

                if let errorMessage {
                    WarningBannerView(message: errorMessage, iconName: "wifi.exclamationmark")
                }

                kpiGrid

                quickLinksSection

                liveMonitorSection
            }
            .padding(DesignTokens.Spacing.s4)
        }
        .background(DesignTokens.Colors.adaptiveCanvas.ignoresSafeArea())
        .navigationTitle(l10n.t("opsLead.liveMonitor"))
        .toolbar {
            ToolbarItem(placement: .topBarTrailing) {
                Button {
                    Task { await loadOverview() }
                } label: {
                    Image(systemName: "arrow.clockwise")
                }
                .accessibilityLabel(l10n.t("customer.refreshNow"))
            }
        }
        .refreshable {
            await loadOverview()
        }
        .sheet(item: $selectedJob) { job in
            OpsJobChecklistSheet(jobId: job.id)
        }
        .task(id: l10n.locale) {
            await loadOverview()
            while !Task.isCancelled {
                try? await Task.sleep(for: .seconds(20))
                if Task.isCancelled { break }
                await loadOverview()
            }
        }
    }

    private var kpiGrid: some View {
        HStack(spacing: DesignTokens.Spacing.s2) {
            kpiCard(value: "\(jobs.count)", label: l10n.t("nav.jobs"), isWarning: false)
            kpiCard(value: "\(activeCrewCount)", label: l10n.t("role.employee"), isWarning: false)
            kpiCard(
                value: "\(notifications.count)",
                label: l10n.t("opsLead.inactivityWarnings"),
                isWarning: !notifications.isEmpty
            )
        }
    }

    private func kpiCard(value: String, label: String, isWarning: Bool) -> some View {
        VStack(spacing: 4) {
            Text(value)
                .font(.title2.bold().monospacedDigit())
                .foregroundStyle(isWarning ? DesignTokens.Status.warning.fg : DesignTokens.Colors.adaptiveTextPrimary)
            Text(label)
                .font(.caption)
                .foregroundStyle(DesignTokens.Colors.adaptiveTextMuted)
                .lineLimit(1)
                .minimumScaleFactor(0.8)
        }
        .frame(maxWidth: .infinity)
        .contentCard(padding: DesignTokens.Spacing.s3)
    }

    private var quickLinksSection: some View {
        HStack(spacing: DesignTokens.Spacing.s2) {
            NavigationLink {
                SiteCustomizerView(
                    customers: customers,
                    sites: sites,
                    templates: templates,
                    onUpdated: { Task { await loadOverview() } }
                )
            } label: {
                Label(l10n.t("opsLead.customizeChecklist"), systemImage: "slider.horizontal.3")
                    .font(.subheadline.weight(.semibold))
                    .frame(maxWidth: .infinity, minHeight: DesignTokens.TouchTargets.iosMin)
            }
            .buttonStyle(.glass)

            NavigationLink {
                OpsUsersView(
                    users: users,
                    customers: customers,
                    allowSysAdmin: allowSysAdmin,
                    onUpdated: {
                        Task {
                            await loadOverview()
                            await session.refreshMe()
                        }
                    }
                )
            } label: {
                Label(l10n.t("nav.users"), systemImage: "person.2")
                    .font(.subheadline.weight(.semibold))
                    .frame(maxWidth: .infinity, minHeight: DesignTokens.TouchTargets.iosMin)
            }
            .buttonStyle(.glass)
        }
    }

    private var liveMonitorSection: some View {
        VStack(alignment: .leading, spacing: DesignTokens.Spacing.s3) {
            Text(l10n.t("opsLead.liveMonitor"))
                .font(.headline)
                .foregroundStyle(DesignTokens.Colors.adaptiveTextPrimary)

            if jobs.isEmpty {
                Text(l10n.t("common.empty"))
                    .font(.subheadline)
                    .foregroundStyle(DesignTokens.Colors.adaptiveTextMuted)
            } else {
                ForEach(jobs) { job in
                    Button {
                        selectedJob = job
                    } label: {
                        HStack(spacing: DesignTokens.Spacing.s2) {
                            VStack(alignment: .leading, spacing: 3) {
                                Text("\(job.scheduledDate)\(job.scheduledStartTime.map { " · \($0)" } ?? "")")
                                    .font(.subheadline.weight(.semibold))
                                    .foregroundStyle(DesignTokens.Colors.adaptiveTextPrimary)
                                Text(jobMeta(job))
                                    .font(.caption)
                                    .foregroundStyle(DesignTokens.Colors.adaptiveTextMuted)
                            }
                            Spacer()
                            VStack(alignment: .trailing, spacing: 4) {
                                JobStatusBadge(status: job.status)
                                if ChecklistGrouping.isJobOverdue(job) {
                                    OverdueBadge()
                                }
                            }
                        }
                        .padding(.vertical, DesignTokens.Spacing.s1)
                        .frame(minHeight: DesignTokens.TouchTargets.iosMin)
                        .contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)
                    if job.id != jobs.last?.id {
                        Divider()
                    }
                }
            }
        }
        .contentCard()
    }

    private func jobMeta(_ job: JobDto) -> String {
        var parts = ["#\(job.id.prefix(8))"]
        if let mins = job.estimatedMinutes, mins > 0 { parts.append("\(mins)m") }
        if let snap = job.priceSnapshot {
            parts.append(ChecklistGrouping.formatSekFromOre(snap.customerPayableOre))
        }
        return parts.joined(separator: " · ")
    }

    private func loadOverview() async {
        errorMessage = nil
        do {
            async let jobsReq = session.api.listJobs(scope: "active")
            async let usersReq = session.api.listUsers()
            async let custReq = session.api.listCustomers()
            async let sitesReq = session.api.listSites()
            async let tplReq = session.api.listTemplates()
            async let notifReq = session.api.listNotifications()

            let (jobsRes, usersRes, custRes, siteRes, tplRes, notifRes) =
                try await (jobsReq, usersReq, custReq, sitesReq, tplReq, notifReq)
            jobs = jobsRes.jobs
            users = usersRes.users
            customers = custRes.customers
            sites = siteRes.sites
            templates = tplRes.templates
            notifications = notifRes.notifications.filter { !$0.isRead }
            let date = PhotoPurgePlanner.parseISO(jobsRes.serverTimestamp) ?? Date()
            lastRefreshed = DateFormatter.localizedString(from: date, dateStyle: .none, timeStyle: .medium)
        } catch {
            errorMessage = error.localizedDescription
        }
    }
}
