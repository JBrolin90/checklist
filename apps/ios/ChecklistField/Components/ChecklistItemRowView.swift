import SwiftUI

struct ChecklistItemRowView: View {
    @Environment(LocalizationStore.self) private var l10n
    let item: JobChecklistItemDto
    let editable: Bool
    var onToggle: ((JobChecklistItemDto) -> Void)?
    var onAddNote: ((JobChecklistItemDto) -> Void)?
    var onAddPhoto: ((JobChecklistItemDto) -> Void)?

    var body: some View {
        let displayText = item.translatedText ?? item.sourceText
        let instructions = item.translatedInstructions ?? item.instructions
        let prerequisites = item.translatedPrerequisites ?? item.prerequisites
        let showFrequency = item.frequencyType != nil && item.frequencyType != .everyVisit
        let isUntranslated = item.translated == false && item.sourceLanguage != l10n.locale

        HStack(alignment: .center, spacing: DesignTokens.Spacing.s2) {
            Button {
                guard editable, let onToggle else { return }
                onToggle(item)
            } label: {
                ZStack {
                    RoundedRectangle(cornerRadius: DesignTokens.Radii.sm, style: .continuous)
                        .fill(item.isCompleted ? DesignTokens.Colors.accentPrimary : DesignTokens.Colors.adaptiveSurface)
                        .frame(width: 28, height: 28)
                    RoundedRectangle(cornerRadius: DesignTokens.Radii.sm, style: .continuous)
                        .strokeBorder(
                            item.isCompleted ? DesignTokens.Colors.accentPrimary : DesignTokens.Colors.borderStrong,
                            lineWidth: 2
                        )
                        .frame(width: 28, height: 28)
                    if item.isCompleted {
                        Image(systemName: "checkmark")
                            .font(.subheadline.weight(.bold))
                            .foregroundStyle(DesignTokens.Colors.textInverse)
                    }
                }
                .frame(minWidth: DesignTokens.TouchTargets.iosMin, minHeight: DesignTokens.TouchTargets.checklistRowMinHeight)
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .disabled(!editable || onToggle == nil)
            .sensoryFeedback(.selection, trigger: item.isCompleted)
            .accessibilityLabel(
                item.isCompleted ? l10n.t("employee.uncompleteItem") : l10n.t("employee.completeItem")
            )

            VStack(alignment: .leading, spacing: 3) {
                Text(displayText)
                    .font(.body)
                    .foregroundStyle(
                        item.isCompleted
                            ? DesignTokens.Colors.adaptiveTextMuted
                            : DesignTokens.Colors.adaptiveTextPrimary
                    )
                    .strikethrough(item.isCompleted)

                if showFrequency || (item.estimatedMinutes ?? 0) > 0 {
                    Text(metaLine(showFrequency: showFrequency))
                        .font(.caption)
                        .foregroundStyle(DesignTokens.Colors.adaptiveTextMuted)
                }

                if let instructions, !instructions.isEmpty {
                    Text(instructions)
                        .font(.caption)
                        .foregroundStyle(DesignTokens.Colors.adaptiveTextSecondary)
                }

                if let prerequisites, !prerequisites.isEmpty {
                    Text("\(l10n.t("opsLead.prerequisites")): \(prerequisites)")
                        .font(.caption)
                        .foregroundStyle(DesignTokens.Colors.adaptiveTextSecondary)
                }

                if isUntranslated {
                    Text("\(l10n.t("customer.untranslatedIndicator")) (\(item.sourceLanguage.label))")
                        .font(.caption2)
                        .foregroundStyle(DesignTokens.Status.warning.fg)
                }
            }
            .padding(.vertical, DesignTokens.Spacing.s2)
            .frame(maxWidth: .infinity, alignment: .leading)

            if editable {
                GlassEffectContainer(spacing: DesignTokens.Spacing.s1) {
                    HStack(spacing: DesignTokens.Spacing.s1) {
                        if let onAddNote {
                            Button {
                                onAddNote(item)
                            } label: {
                                Image(systemName: "note.text.badge.plus")
                                    .font(.subheadline)
                                    .frame(width: 36, height: 36)
                            }
                            .buttonStyle(.glass)
                            .accessibilityLabel(l10n.t("employee.addNote"))
                        }
                        if let onAddPhoto {
                            Button {
                                onAddPhoto(item)
                            } label: {
                                Image(systemName: "camera")
                                    .font(.subheadline)
                                    .frame(width: 36, height: 36)
                            }
                            .buttonStyle(.glass)
                            .accessibilityLabel(l10n.t("employee.addPhoto"))
                        }
                    }
                }
            }
        }
        .padding(.trailing, DesignTokens.Spacing.s2)
        .frame(minHeight: DesignTokens.TouchTargets.checklistRowMinHeight)
        .background(
            RoundedRectangle(cornerRadius: DesignTokens.Radii.md, style: .continuous)
                .fill(DesignTokens.Colors.adaptiveSurface)
        )
        .overlay(
            RoundedRectangle(cornerRadius: DesignTokens.Radii.md, style: .continuous)
                .strokeBorder(DesignTokens.Colors.adaptiveBorderSubtle, lineWidth: 1)
        )
    }

    private func metaLine(showFrequency: Bool) -> String {
        var parts: [String] = []
        if showFrequency, let freq = item.frequencyType {
            parts.append(l10n.t(freq.translationKey))
        }
        if let mins = item.estimatedMinutes, mins > 0 {
            parts.append("\(mins)m")
        }
        return parts.joined(separator: " · ")
    }
}
