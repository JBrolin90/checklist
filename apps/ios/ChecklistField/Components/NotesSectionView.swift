import SwiftUI

struct NotesSectionView: View {
    @Environment(LocalizationStore.self) private var l10n
    let notes: [JobNoteDto]
    let editable: Bool
    var targetItemLabel: String?
    var onClearTargetItem: (() -> Void)?
    var onSubmitNote: ((String) async -> Void)?

    @State private var draft = ""
    @State private var isSaving = false
    @State private var showOriginalIds: Set<String> = []

    var body: some View {
        VStack(alignment: .leading, spacing: DesignTokens.Spacing.s3) {
            Text("\(l10n.t("customer.notes")) (\(notes.count))")
                .font(.headline)
                .foregroundStyle(DesignTokens.Colors.adaptiveTextPrimary)

            if editable, let onSubmitNote {
                VStack(alignment: .leading, spacing: DesignTokens.Spacing.s2) {
                    if let targetItemLabel {
                        HStack(spacing: DesignTokens.Spacing.s2) {
                            Text(targetItemLabel)
                                .font(.caption.weight(.medium))
                                .foregroundStyle(DesignTokens.Colors.accentPrimary)
                                .lineLimit(1)
                            Spacer()
                            if let onClearTargetItem {
                                Button(action: onClearTargetItem) {
                                    Image(systemName: "xmark.circle.fill")
                                        .foregroundStyle(DesignTokens.Colors.accentPrimary)
                                }
                                .buttonStyle(.plain)
                            }
                        }
                        .padding(.horizontal, DesignTokens.Spacing.s3)
                        .padding(.vertical, DesignTokens.Spacing.s1)
                        .background(
                            Capsule().fill(DesignTokens.Colors.accentPrimaryMuted)
                        )
                    }

                    TextField(l10n.t("employee.notePlaceholder"), text: $draft, axis: .vertical)
                        .lineLimit(2...5)
                        .padding(DesignTokens.Spacing.s3)
                        .background(
                            RoundedRectangle(cornerRadius: DesignTokens.Radii.md, style: .continuous)
                                .fill(DesignTokens.Colors.adaptiveSurfaceSubtle)
                        )

                    Button {
                        let trimmed = draft.trimmingCharacters(in: .whitespacesAndNewlines)
                        guard !trimmed.isEmpty else { return }
                        isSaving = true
                        Task {
                            await onSubmitNote(trimmed)
                            draft = ""
                            isSaving = false
                        }
                    } label: {
                        HStack {
                            if isSaving {
                                ProgressView()
                                    .tint(DesignTokens.Colors.textInverse)
                            }
                            Text(isSaving ? l10n.t("common.loading") : l10n.t("employee.addNote"))
                                .fontWeight(.semibold)
                        }
                        .frame(maxWidth: .infinity, minHeight: DesignTokens.TouchTargets.iosMin)
                    }
                    .buttonStyle(.glassProminent)
                    .tint(DesignTokens.Colors.accentPrimary)
                    .disabled(isSaving || draft.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
                }
            }

            if notes.isEmpty {
                Text(l10n.t("common.empty"))
                    .font(.subheadline)
                    .foregroundStyle(DesignTokens.Colors.adaptiveTextMuted)
            } else {
                VStack(spacing: DesignTokens.Spacing.s2) {
                    ForEach(notes) { note in
                        noteRow(note)
                    }
                }
            }
        }
        .contentCard()
    }

    @ViewBuilder
    private func noteRow(_ note: JobNoteDto) -> some View {
        let hasDistinctTranslation = (note.translatedText != nil) && (note.translatedText != note.originalText)
        let showingOriginal = showOriginalIds.contains(note.id)
        let bodyText = showingOriginal ? note.originalText : (note.translatedText ?? note.originalText)
        let isUntranslated = note.translated == false && note.sourceLanguage != l10n.locale

        VStack(alignment: .leading, spacing: DesignTokens.Spacing.s1) {
            Text(bodyText)
                .font(.subheadline)
                .foregroundStyle(DesignTokens.Colors.adaptiveTextPrimary)

            HStack {
                Text(metaLabel(note))
                    .font(.caption)
                    .foregroundStyle(DesignTokens.Colors.adaptiveTextMuted)
                Spacer()
                if hasDistinctTranslation {
                    Button(showingOriginal ? l10n.t("customer.showTranslated") : l10n.t("customer.showOriginal")) {
                        if showingOriginal {
                            showOriginalIds.remove(note.id)
                        } else {
                            showOriginalIds.insert(note.id)
                        }
                    }
                    .font(.caption.weight(.semibold))
                    .foregroundStyle(DesignTokens.Colors.accentPrimary)
                }
            }

            if isUntranslated {
                Text(l10n.t("customer.untranslatedIndicator"))
                    .font(.caption2)
                    .foregroundStyle(DesignTokens.Status.warning.fg)
            }
        }
        .padding(DesignTokens.Spacing.s3)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(
            RoundedRectangle(cornerRadius: DesignTokens.Radii.md, style: .continuous)
                .fill(DesignTokens.Colors.adaptiveSurfaceSubtle)
        )
    }

    private func metaLabel(_ note: JobNoteDto) -> String {
        let author = note.authorDisplayName.map { "\($0) · " } ?? ""
        let time = PhotoPurgePlanner.parseISO(note.createdAt)
            .map { DateFormatter.localizedString(from: $0, dateStyle: .none, timeStyle: .short) }
            ?? ""
        return "\(author)\(note.sourceLanguage.label)\(time.isEmpty ? "" : " · \(time)")"
    }
}
