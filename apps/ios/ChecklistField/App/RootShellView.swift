import SwiftUI

struct RootShellView: View {
    @Environment(AppSession.self) private var session
    @Environment(LocalizationStore.self) private var l10n

    var body: some View {
        Group {
            if session.isBootstrapping {
                ZStack {
                    DesignTokens.Colors.adaptiveCanvas.ignoresSafeArea()
                    VStack(spacing: DesignTokens.Spacing.s3) {
                        ProgressView()
                            .controlSize(.large)
                        Text(l10n.t("common.loading"))
                            .font(.subheadline)
                            .foregroundStyle(DesignTokens.Colors.adaptiveTextMuted)
                    }
                }
            } else if let user = session.user {
                authenticatedTabs(for: user)
            } else {
                AuthView()
            }
        }
    }

    @ViewBuilder
    private func authenticatedTabs(for user: AuthSessionUser) -> some View {
        let workspaces = RoleNavigation.resolveAvailableScreens(user.effectiveRoles)
        let allowSysAdmin = RoleNavigation.userHasRole(user, .sysAdmin)

        TabView {
            ForEach(workspaces) { target in
                Tab(l10n.t(target.translationKey), systemImage: target.iconName) {
                    NavigationStack {
                        switch target {
                        case .employee:
                            EmployeeHomeView()
                        case .customer:
                            CustomerJobsView()
                        case .opsLead:
                            OpsLeadDashboardView(allowSysAdmin: allowSysAdmin)
                        }
                    }
                }
            }

            Tab(l10n.t("nav.settings"), systemImage: "person.crop.circle") {
                NavigationStack {
                    ProfileSettingsView()
                }
            }
        }
        .tabBarMinimizeBehavior(.onScrollDown)
    }
}
