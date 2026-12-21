import SwiftUI

enum SemanticPalette {
    static func tone(for status: JobStatus) -> DesignTone {
        switch status {
        case .scheduled: return DesignTokens.Status.pending
        case .inProgress: return DesignTokens.Status.inProgress
        case .awaitingSignoff: return DesignTokens.Status.awaitingSignoff
        case .completed: return DesignTokens.Status.completed
        case .cancelled: return DesignTokens.Status.cancelled
        }
    }

    static func tone(for role: UserRole) -> DesignTone {
        switch role {
        case .employee: return DesignTokens.Role.employee
        case .customer: return DesignTokens.Role.customer
        case .opsLead: return DesignTokens.Role.opsLead
        case .sysAdmin: return DesignTokens.Role.sysAdmin
        }
    }
}

/// Clean elevated content surface ensuring high readability regardless of iOS 27
/// user-controlled Liquid Glass transparency slider settings.
struct ContentCardModifier: ViewModifier {
    var padding: CGFloat = DesignTokens.Spacing.s4

    func body(content: Content) -> some View {
        content
            .padding(padding)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(
                RoundedRectangle(cornerRadius: DesignTokens.Radii.lg, style: .continuous)
                    .fill(DesignTokens.Colors.adaptiveSurface)
            )
            .overlay(
                RoundedRectangle(cornerRadius: DesignTokens.Radii.lg, style: .continuous)
                    .strokeBorder(DesignTokens.Colors.adaptiveBorderSubtle, lineWidth: 1)
            )
    }
}

/// Calm warning callout banner for unsynced photos or inline validation warnings.
struct WarningBannerView: View {
    let message: String
    var iconName: String = "exclamationmark.triangle.fill"
    var actionTitle: String?
    var action: (() -> Void)?

    var body: some View {
        HStack(spacing: DesignTokens.Spacing.s2) {
            Image(systemName: iconName)
                .foregroundStyle(DesignTokens.Status.warning.solid)
            Text(message)
                .font(.subheadline.weight(.semibold))
                .foregroundStyle(DesignTokens.Status.warning.fg)
                .frame(maxWidth: .infinity, alignment: .leading)
            if let actionTitle, let action {
                Button(actionTitle, action: action)
                    .buttonStyle(.glass)
                    .font(.caption.weight(.semibold))
            }
        }
        .padding(DesignTokens.Spacing.s3)
        .background(
            RoundedRectangle(cornerRadius: DesignTokens.Radii.md, style: .continuous)
                .fill(DesignTokens.Status.warning.bg)
        )
        .overlay(
            RoundedRectangle(cornerRadius: DesignTokens.Radii.md, style: .continuous)
                .strokeBorder(DesignTokens.Status.warning.border, lineWidth: 1)
        )
    }
}

/// Liquid Glass capsule pill used for statuses, roles, and live-sync indicators.
struct GlassPillBadge: View {
    let title: String
    let tone: DesignTone
    var systemImage: String?

    var body: some View {
        HStack(spacing: DesignTokens.Spacing.s1) {
            if let systemImage {
                Image(systemName: systemImage)
                    .font(.caption2.weight(.bold))
            }
            Text(title)
                .font(.caption.weight(.semibold))
                .lineLimit(1)
        }
        .foregroundStyle(tone.fg)
        .padding(.horizontal, DesignTokens.Spacing.s2 + 2)
        .padding(.vertical, DesignTokens.Spacing.s1)
        .background(
            Capsule()
                .fill(tone.bg.opacity(0.9))
        )
        .glassEffect(.regular.tint(tone.solid.opacity(0.16)), in: .capsule)
    }
}

/// Reusable Liquid Glass floating dock container for grouped interactive actions.
struct GlassActionDock<Content: View>: View {
    let spacing: CGFloat
    @ViewBuilder let content: () -> Content

    init(spacing: CGFloat = DesignTokens.Spacing.s3, @ViewBuilder content: @escaping () -> Content) {
        self.spacing = spacing
        self.content = content
    }

    var body: some View {
        GlassEffectContainer(spacing: spacing) {
            HStack(spacing: spacing) {
                content()
            }
            .padding(.horizontal, DesignTokens.Spacing.s4)
            .padding(.vertical, DesignTokens.Spacing.s2)
        }
    }
}

extension View {
    func contentCard(padding: CGFloat = DesignTokens.Spacing.s4) -> some View {
        modifier(ContentCardModifier(padding: padding))
    }
}
