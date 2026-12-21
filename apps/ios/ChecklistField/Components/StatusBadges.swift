import SwiftUI

struct JobStatusBadge: View {
    @Environment(LocalizationStore.self) private var l10n
    let status: JobStatus

    var body: some View {
        GlassPillBadge(
            title: l10n.t(status.translationKey),
            tone: SemanticPalette.tone(for: status),
            systemImage: iconName
        )
    }

    private var iconName: String {
        switch status {
        case .scheduled: return "clock"
        case .inProgress: return "play.circle.fill"
        case .awaitingSignoff: return "signature"
        case .completed: return "checkmark.circle.fill"
        case .cancelled: return "xmark.circle"
        }
    }
}

struct RoleBadge: View {
    @Environment(LocalizationStore.self) private var l10n
    let role: UserRole

    var body: some View {
        GlassPillBadge(
            title: l10n.t(role.translationKey),
            tone: SemanticPalette.tone(for: role)
        )
    }
}

struct OverdueBadge: View {
    @Environment(LocalizationStore.self) private var l10n

    var body: some View {
        GlassPillBadge(
            title: l10n.t("jobs.overdue"),
            tone: DesignTokens.Status.danger,
            systemImage: "exclamationmark.circle.fill"
        )
    }
}
