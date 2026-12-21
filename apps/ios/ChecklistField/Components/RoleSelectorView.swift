import SwiftUI

struct RoleSelectorView: View {
    @Environment(LocalizationStore.self) private var l10n
    @Binding var selectedRoles: [UserRole]
    let allowSysAdmin: Bool
    var disabled: Bool = false

    private var availableRoles: [UserRole] {
        UserRole.allCases.filter { allowSysAdmin || $0 != .sysAdmin }
    }

    var body: some View {
        VStack(alignment: .leading, spacing: DesignTokens.Spacing.s2) {
            Text(l10n.t("users.selectRoles"))
                .font(.caption.weight(.semibold))
                .foregroundStyle(DesignTokens.Colors.adaptiveTextSecondary)

            GlassEffectContainer(spacing: DesignTokens.Spacing.s2) {
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: DesignTokens.Spacing.s2) {
                        ForEach(availableRoles) { role in
                            let isSelected = selectedRoles.contains(role)
                            let tone = SemanticPalette.tone(for: role)
                            Button {
                                toggle(role)
                            } label: {
                                HStack(spacing: DesignTokens.Spacing.s1) {
                                    Image(systemName: isSelected ? "checkmark.circle.fill" : "circle")
                                        .font(.caption)
                                    Text(l10n.t(role.translationKey))
                                        .font(.caption.weight(.semibold))
                                }
                                .foregroundStyle(isSelected ? tone.fg : DesignTokens.Colors.adaptiveTextPrimary)
                                .padding(.horizontal, DesignTokens.Spacing.s3)
                                .padding(.vertical, DesignTokens.Spacing.s2)
                            }
                            .glassEffect(
                                isSelected
                                    ? .regular.tint(tone.solid.opacity(0.28)).interactive()
                                    : .regular.interactive(),
                                in: .capsule
                            )
                            .disabled(disabled)
                        }
                    }
                }
            }
        }
    }

    private func toggle(_ role: UserRole) {
        if let idx = selectedRoles.firstIndex(of: role) {
            selectedRoles.remove(at: idx)
        } else {
            selectedRoles.append(role)
        }
    }
}
