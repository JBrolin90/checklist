import SwiftUI

struct GroupedChecklistView: View {
    @Environment(LocalizationStore.self) private var l10n
    let items: [JobChecklistItemDto]
    let editable: Bool
    var onToggle: ((JobChecklistItemDto) -> Void)?
    var onAddNote: ((JobChecklistItemDto) -> Void)?
    var onAddPhoto: ((JobChecklistItemDto) -> Void)?

    @State private var collapsedKeys: Set<String> = []

    var body: some View {
        let groups = ChecklistGrouping.groupChecklistItemsBySection(items)
        let showFloors = ChecklistGrouping.hasMultipleFloors(groups)
        let floorBreaks = computeFloorBreaks(groups: groups, showFloors: showFloors)

        VStack(alignment: .leading, spacing: DesignTokens.Spacing.s3) {
            ForEach(Array(groups.enumerated()), id: \.element.id) { index, group in
                if floorBreaks.contains(index), let floor = group.floor {
                    Text(ChecklistGrouping.formatFloorLabel(floor, locale: l10n.locale))
                        .font(.headline)
                        .foregroundStyle(DesignTokens.Colors.adaptiveTextPrimary)
                        .padding(.top, DesignTokens.Spacing.s2)
                }

                sectionCard(group: group, showFloors: showFloors)
            }
        }
    }

    private func computeFloorBreaks(groups: [ChecklistSectionGroup], showFloors: Bool) -> Set<Int> {
        guard showFloors else { return [] }
        var breaks = Set<Int>()
        var lastFloor: Int?
        for (idx, group) in groups.enumerated() {
            if let floor = group.floor, floor != lastFloor {
                breaks.insert(idx)
                lastFloor = floor
            }
        }
        return breaks
    }

    @ViewBuilder
    private func sectionCard(group: ChecklistSectionGroup, showFloors: Bool) -> some View {
        let isCollapsed = collapsedKeys.contains(group.key)
        let headerTitle = resolvedTitle(group: group, showFloors: showFloors)

        VStack(alignment: .leading, spacing: DesignTokens.Spacing.s2) {
            if let headerTitle {
                Button {
                    withAnimation(.snappy(duration: 0.22)) {
                        if isCollapsed {
                            collapsedKeys.remove(group.key)
                        } else {
                            collapsedKeys.insert(group.key)
                        }
                    }
                } label: {
                    HStack(spacing: DesignTokens.Spacing.s2) {
                        Image(systemName: isCollapsed ? "chevron.right" : "chevron.down")
                            .font(.caption.weight(.bold))
                            .foregroundStyle(DesignTokens.Colors.adaptiveTextSecondary)
                        Text(headerTitle.uppercased())
                            .font(.caption.weight(.bold))
                            .tracking(0.5)
                            .foregroundStyle(DesignTokens.Colors.adaptiveTextSecondary)
                        Spacer()
                        Text("\(group.completedCount)/\(group.totalCount)\(group.estimatedMinutes > 0 ? " · \(group.estimatedMinutes)m" : "")")
                            .font(.caption.weight(.semibold))
                            .foregroundStyle(DesignTokens.Colors.adaptiveTextMuted)
                            .monospacedDigit()
                    }
                    .frame(minHeight: DesignTokens.TouchTargets.iosMin)
                    .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
            }

            if !isCollapsed {
                VStack(spacing: DesignTokens.Spacing.s2) {
                    ForEach(group.items) { item in
                        ChecklistItemRowView(
                            item: item,
                            editable: editable,
                            onToggle: onToggle,
                            onAddNote: onAddNote,
                            onAddPhoto: onAddPhoto
                        )
                    }
                }
            }
        }
    }

    private func resolvedTitle(group: ChecklistSectionGroup, showFloors: Bool) -> String? {
        guard let title = group.title else { return nil }
        if !showFloors, let floor = group.floor {
            return ChecklistGrouping.formatRoomWithFloor(title, floor: floor, locale: l10n.locale)
        }
        return title
    }
}
