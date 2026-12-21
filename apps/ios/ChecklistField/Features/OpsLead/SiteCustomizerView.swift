import SwiftUI

struct SiteCustomizerView: View {
    @Environment(AppSession.self) private var session
    @Environment(LocalizationStore.self) private var l10n

    let customers: [CustomerDto]
    let sites: [SiteDto]
    let templates: [ChecklistTemplateDto]
    let onUpdated: () -> Void

    @State private var selectedSiteId = ""
    @State private var resolved: SiteResolvedChecklistResponseDto?
    @State private var sectionInput = ""
    @State private var textInput = ""
    @State private var errorMessage: String?

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: DesignTokens.Spacing.s3) {
                if let errorMessage {
                    WarningBannerView(message: errorMessage, iconName: "exclamationmark.circle.fill")
                }

                VStack(alignment: .leading, spacing: DesignTokens.Spacing.s2) {
                    Text(l10n.t("opsLead.customizeChecklist"))
                        .font(.headline)
                    Picker("Site", selection: $selectedSiteId) {
                        ForEach(sites) { site in
                            let customerName = site.customerId.flatMap { cid in customers.first(where: { $0.id == cid })?.name }
                            Text([customerName, site.name].compactMap { $0 }.joined(separator: " · "))
                                .tag(site.id)
                        }
                    }
                    .pickerStyle(.menu)
                }
                .contentCard()

                if let resolved {
                    templatePickerCard(resolved)
                    baseItemsCard(resolved)
                    addOverrideCard(resolved)
                }
            }
            .padding(DesignTokens.Spacing.s4)
        }
        .background(DesignTokens.Colors.adaptiveCanvas.ignoresSafeArea())
        .navigationTitle(l10n.t("opsLead.siteOverrides"))
        .onAppear {
            if selectedSiteId.isEmpty, let first = sites.first?.id {
                selectedSiteId = first
            }
        }
        .task(id: selectedSiteId) {
            await loadResolved()
        }
    }

    private func templatePickerCard(_ resolved: SiteResolvedChecklistResponseDto) -> some View {
        VStack(alignment: .leading, spacing: DesignTokens.Spacing.s2) {
            Text(l10n.t("opsLead.baseChecklist"))
                .font(.subheadline.weight(.semibold))
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: DesignTokens.Spacing.s2) {
                    templateChip(id: nil, title: "Default", isActive: resolved.site.baseTemplateId == nil)
                    ForEach(templates) { tpl in
                        templateChip(
                            id: tpl.id,
                            title: tpl.translatedName ?? tpl.name,
                            isActive: resolved.site.baseTemplateId == tpl.id
                        )
                    }
                }
            }
        }
        .contentCard()
    }

    private func templateChip(id: String?, title: String, isActive: Bool) -> some View {
        Button {
            Task {
                do {
                    _ = try await session.api.updateSite(siteId: selectedSiteId, baseTemplateId: id)
                    onUpdated()
                    await loadResolved()
                } catch {
                    errorMessage = error.localizedDescription
                }
            }
        } label: {
            Text(title)
                .font(.caption.weight(.semibold))
                .foregroundStyle(isActive ? DesignTokens.Colors.textInverse : DesignTokens.Colors.adaptiveTextPrimary)
                .padding(.horizontal, DesignTokens.Spacing.s3)
                .padding(.vertical, DesignTokens.Spacing.s2)
        }
        .glassEffect(
            isActive ? .regular.tint(DesignTokens.Colors.accentPrimary).interactive() : .regular.interactive(),
            in: .capsule
        )
    }

    private func baseItemsCard(_ resolved: SiteResolvedChecklistResponseDto) -> some View {
        let subtractMap = Dictionary(
            uniqueKeysWithValues: resolved.overrides
                .filter { $0.overrideType == "subtract" && $0.targetTemplateItemId != nil }
                .map { ($0.targetTemplateItemId!, $0.id) }
        )
        let addOverrides = resolved.overrides.filter { $0.overrideType == "add" }

        return VStack(alignment: .leading, spacing: DesignTokens.Spacing.s2) {
            ForEach(resolved.baseItems) { item in
                let excludedId = subtractMap[item.id]
                HStack {
                    Text("\(item.sectionName.map { "[\($0)] " } ?? "")\(item.sourceText)")
                        .font(.subheadline)
                        .strikethrough(excludedId != nil)
                        .foregroundStyle(excludedId != nil ? DesignTokens.Colors.adaptiveTextMuted : DesignTokens.Colors.adaptiveTextPrimary)
                    Spacer()
                    Button(excludedId != nil ? l10n.t("opsLead.restoreItem") : l10n.t("opsLead.subtractItem")) {
                        Task { await toggleBaseItem(item: item, excludedId: excludedId, templateId: resolved.effectiveTemplate?.id) }
                    }
                    .buttonStyle(.glass)
                    .font(.caption)
                }
                Divider()
            }

            ForEach(addOverrides) { ov in
                HStack {
                    Text("+ \(ov.sectionName.map { "[\($0)] " } ?? "")\(ov.sourceText ?? "")")
                        .font(.subheadline)
                    Spacer()
                    Button(l10n.t("common.delete")) {
                        Task {
                            _ = try? await session.api.deleteSiteOverride(overrideId: ov.id)
                            await loadResolved()
                        }
                    }
                    .buttonStyle(.glass)
                    .font(.caption)
                }
            }
        }
        .contentCard()
    }

    private func addOverrideCard(_ resolved: SiteResolvedChecklistResponseDto) -> some View {
        VStack(alignment: .leading, spacing: DesignTokens.Spacing.s2) {
            TextField("\(l10n.t("opsLead.sectionName")) (optional)", text: $sectionInput)
                .padding(DesignTokens.Spacing.s3)
                .background(RoundedRectangle(cornerRadius: DesignTokens.Radii.md).fill(DesignTokens.Colors.adaptiveSurfaceSubtle))
            TextField(l10n.t("opsLead.addItem"), text: $textInput)
                .padding(DesignTokens.Spacing.s3)
                .background(RoundedRectangle(cornerRadius: DesignTokens.Radii.md).fill(DesignTokens.Colors.adaptiveSurfaceSubtle))
            Button {
                Task { await addCustomItem(templateId: resolved.effectiveTemplate?.id) }
            } label: {
                Text(l10n.t("opsLead.addItem"))
                    .fontWeight(.semibold)
                    .frame(maxWidth: .infinity, minHeight: DesignTokens.TouchTargets.iosMin)
            }
            .buttonStyle(.glassProminent)
            .tint(DesignTokens.Colors.accentPrimary)
            .disabled(resolved.effectiveTemplate == nil || textInput.trimmingCharacters(in: .whitespaces).isEmpty)
        }
        .contentCard()
    }

    private func loadResolved() async {
        guard !selectedSiteId.isEmpty else { return }
        errorMessage = nil
        do {
            resolved = try await session.api.getSiteResolvedChecklist(siteId: selectedSiteId)
        } catch {
            errorMessage = error.localizedDescription
        }
    }

    private func toggleBaseItem(item: TemplateItemDto, excludedId: String?, templateId: String?) async {
        guard let templateId else { return }
        do {
            if let excludedId {
                _ = try await session.api.deleteSiteOverride(overrideId: excludedId)
            } else {
                _ = try await session.api.createSiteOverride(
                    CreateSiteOverrideRequest(
                        siteId: selectedSiteId,
                        templateId: templateId,
                        overrideType: "subtract",
                        targetTemplateItemId: item.id,
                        sectionName: nil,
                        sourceLanguage: nil,
                        sourceText: nil,
                        sortOrder: nil
                    )
                )
            }
            await loadResolved()
        } catch {
            errorMessage = error.localizedDescription
        }
    }

    private func addCustomItem(templateId: String?) async {
        let trimmed = textInput.trimmingCharacters(in: .whitespacesAndNewlines)
        guard let templateId, !trimmed.isEmpty else { return }
        do {
            _ = try await session.api.createSiteOverride(
                CreateSiteOverrideRequest(
                    siteId: selectedSiteId,
                    templateId: templateId,
                    overrideType: "add",
                    targetTemplateItemId: nil,
                    sectionName: sectionInput.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty ? nil : sectionInput.trimmingCharacters(in: .whitespacesAndNewlines),
                    sourceLanguage: l10n.locale,
                    sourceText: trimmed,
                    sortOrder: 1000
                )
            )
            sectionInput = ""
            textInput = ""
            await loadResolved()
        } catch {
            errorMessage = error.localizedDescription
        }
    }
}
