import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import {
  groupChecklistItemsBySection,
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
  const groups = groupChecklistItemsBySection(items);

  return (
    <View style={styles.list}>
      {groups.map((group) => (
        <View key={group.key} style={styles.group}>
          {group.title ? <Text style={styles.sectionHeader}>{group.title}</Text> : null}
          {group.items.map((item) => (
            <ChecklistItemRow
              key={item.id}
              item={item}
              locale={locale}
              editable={editable}
              onToggle={onToggle}
              onAddNote={onAddNote}
              onAddPhoto={onAddPhoto}
            />
          ))}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: spacing[3] },
  group: { gap: spacing[2] },
  sectionHeader: {
    fontSize: typography.scale.xs.fontSize,
    fontWeight: typography.fontWeights.bold,
    color: colors.text.secondary,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    paddingHorizontal: spacing[1],
  },
});
