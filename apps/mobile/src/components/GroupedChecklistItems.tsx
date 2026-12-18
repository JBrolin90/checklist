import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import {
  formatFloorLabel,
  formatRoomWithFloor,
  groupChecklistItemsBySection,
  hasMultipleFloors,
  type JobChecklistItemDto,
  type SupportedLocale,
} from '@checklist/shared';
import { colors, spacing, typography } from '@checklist/ui-design';
import { ChecklistItemRow } from './ChecklistItemRow';

export interface GroupedChecklistItemsProps {
  items: JobChecklistItemDto[];
  locale: SupportedLocale;
  editable?: boolean;
  onToggle?: (item: JobChecklistItemDto) => void;
  onAddNote?: (item: JobChecklistItemDto) => void;
  onAddPhoto?: (item: JobChecklistItemDto) => void;
}

export function GroupedChecklistItems({
  items,
  locale,
  editable = false,
  onToggle,
  onAddNote,
  onAddPhoto,
}: GroupedChecklistItemsProps) {
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const groups = groupChecklistItemsBySection(items);
  const showFloorHeaders = hasMultipleFloors(groups);
  let lastFloor: number | null = null;

  const toggleGroup = (key: string) => {
    setCollapsed((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  return (
    <View style={styles.list}>
      {groups.map((group) => {
        const isCollapsed = Boolean(collapsed[group.key]);
        const renderFloorHeader =
          showFloorHeaders && group.floor !== null && group.floor !== lastFloor;
        if (group.floor !== null) lastFloor = group.floor;
        const headerLabel =
          group.title && !showFloorHeaders && group.floor !== null
            ? formatRoomWithFloor(group.title, group.floor, locale)
            : group.title;
        return (
          <View key={group.key} style={styles.group}>
            {renderFloorHeader && group.floor !== null ? (
              <Text style={styles.floorHeader}>{formatFloorLabel(group.floor, locale)}</Text>
            ) : null}
            {headerLabel ? (
              <Pressable onPress={() => toggleGroup(group.key)} style={styles.sectionHeaderRow}>
                <Text style={styles.sectionHeader}>
                  {isCollapsed ? '▸ ' : '▾ '}
                  {headerLabel}
                </Text>
                <Text style={styles.sectionMeta}>
                  {group.completedCount}/{group.totalCount}
                  {group.estimatedMinutes > 0 ? ` · ${group.estimatedMinutes}m` : ''}
                </Text>
              </Pressable>
            ) : null}
            {!isCollapsed
              ? group.items.map((item) => (
                  <ChecklistItemRow
                    key={item.id}
                    item={item}
                    locale={locale}
                    editable={editable}
                    onToggle={onToggle}
                    onAddNote={onAddNote}
                    onAddPhoto={onAddPhoto}
                  />
                ))
              : null}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: spacing[3] },
  group: { gap: spacing[2] },
  floorHeader: {
    fontSize: typography.scale.sm.fontSize,
    fontWeight: typography.fontWeights.bold,
    color: colors.text.primary,
    paddingHorizontal: spacing[1],
    paddingTop: spacing[2],
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing[1],
    paddingVertical: spacing[1],
  },
  sectionHeader: {
    fontSize: typography.scale.xs.fontSize,
    fontWeight: typography.fontWeights.bold,
    color: colors.text.secondary,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  sectionMeta: {
    fontSize: typography.scale.xs.fontSize,
    color: colors.text.muted,
    fontWeight: typography.fontWeights.semibold,
  },
});
