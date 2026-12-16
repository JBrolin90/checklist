import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { t, type JobChecklistItemDto, type SupportedLocale } from '@checklist/shared';
import { colors, radii, spacing, typography } from '@checklist/ui-design';
import { usePlatformTheme } from '../hooks/usePlatformTheme';

export interface ChecklistItemRowProps {
  item: JobChecklistItemDto;
  locale: SupportedLocale;
  editable?: boolean;
  onToggle?: (item: JobChecklistItemDto) => void;
  onAddNote?: (item: JobChecklistItemDto) => void;
  onAddPhoto?: (item: JobChecklistItemDto) => void;
}

export function ChecklistItemRow({
  item,
  locale,
  editable = false,
  onToggle,
  onAddNote,
  onAddPhoto,
}: ChecklistItemRowProps) {
  const { tokens } = usePlatformTheme();
  const displayText = item.translatedText || item.sourceText;
  const displayInstr = item.translatedInstructions ?? item.instructions;
  const displayPrereq = item.translatedPrerequisites ?? item.prerequisites;
  const showFreq = item.frequencyType && item.frequencyType !== 'every_visit';
  const isUntranslated = item.translated === false && item.sourceLanguage !== locale;

  return (
    <View style={[styles.row, { minHeight: tokens.checklistRowMinHeight }]}>
      <Pressable
        onPress={editable && onToggle ? () => onToggle(item) : undefined}
        disabled={!editable || !onToggle}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: item.isCompleted }}
        accessibilityLabel={
          item.isCompleted ? t(locale, 'employee.uncompleteItem') : t(locale, 'employee.completeItem')
        }
        style={[
          styles.checkHitArea,
          { minWidth: tokens.checklistRowMinHeight, minHeight: tokens.checklistRowMinHeight },
        ]}
      >
        <View style={[styles.checkbox, item.isCompleted && styles.checkboxChecked]}>
          {item.isCompleted ? <Text style={styles.checkmark}>✓</Text> : null}
        </View>
      </Pressable>

      <View style={styles.content}>
        <Text
          style={[
            styles.itemText,
            { fontFamily: tokens.fontFamily },
            item.isCompleted && styles.itemTextDone,
          ]}
        >
          {displayText}
        </Text>
        {showFreq || (item.estimatedMinutes ?? 0) > 0 ? (
          <Text style={styles.metaHint}>
            {showFreq ? t(locale, `frequency.${item.frequencyType!}`) : ''}
            {showFreq && (item.estimatedMinutes ?? 0) > 0 ? ' · ' : ''}
            {(item.estimatedMinutes ?? 0) > 0 ? `${item.estimatedMinutes}m` : ''}
          </Text>
        ) : null}
        {displayInstr ? <Text style={styles.metaHint}>{displayInstr}</Text> : null}
        {displayPrereq ? (
          <Text style={styles.metaHint}>
            {t(locale, 'opsLead.prerequisites')}: {displayPrereq}
          </Text>
        ) : null}
        {isUntranslated ? (
          <Text style={styles.untranslatedHint}>
            {t(locale, 'customer.untranslatedIndicator')} ({item.sourceLanguage.toUpperCase()})
          </Text>
        ) : null}
      </View>

      {editable ? (
        <View style={styles.actions}>
          {onAddNote ? (
            <Pressable
              onPress={() => onAddNote(item)}
              accessibilityRole="button"
              accessibilityLabel={t(locale, 'employee.addNote')}
              style={[styles.actionBtn, { minHeight: tokens.minTouchTarget, minWidth: tokens.minTouchTarget }]}
            >
              <Text style={styles.actionLabel}>Note</Text>
            </Pressable>
          ) : null}
          {onAddPhoto ? (
            <Pressable
              onPress={() => onAddPhoto(item)}
              accessibilityRole="button"
              accessibilityLabel={t(locale, 'employee.addPhoto')}
              style={[styles.actionBtn, { minHeight: tokens.minTouchTarget, minWidth: tokens.minTouchTarget }]}
            >
              <Text style={styles.actionLabel}>Photo</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface.surface,
    borderWidth: 1,
    borderColor: colors.border.subtle,
    borderRadius: radii.md,
    paddingRight: spacing[2],
    gap: spacing[2],
  },
  checkHitArea: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  checkbox: {
    width: 28,
    height: 28,
    borderRadius: radii.sm,
    borderWidth: 2,
    borderColor: colors.border.strong,
    backgroundColor: colors.surface.surface,
    justifyContent: 'center',
    alignItems: 'center',
  },
  checkboxChecked: {
    backgroundColor: colors.accent.primary,
    borderColor: colors.accent.primary,
  },
  checkmark: {
    color: colors.text.inverse,
    fontSize: 16,
    fontWeight: typography.fontWeights.bold,
  },
  content: {
    flex: 1,
    paddingVertical: spacing[3],
    gap: 2,
  },
  itemText: {
    fontSize: typography.scale.md.fontSize,
    color: colors.text.primary,
    lineHeight: typography.scale.md.lineHeight,
  },
  itemTextDone: {
    textDecorationLine: 'line-through',
    color: colors.text.muted,
  },
  untranslatedHint: {
    fontSize: typography.scale.xs.fontSize,
    color: colors.status.warning.fg,
  },
  metaHint: {
    fontSize: typography.scale.xs.fontSize,
    color: colors.text.muted,
  },
  actions: {
    flexDirection: 'row',
    gap: spacing[1],
  },
  actionBtn: {
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: spacing[2],
    borderRadius: radii.sm,
    backgroundColor: colors.surface.surfaceSubtle,
    borderWidth: 1,
    borderColor: colors.border.subtle,
  },
  actionLabel: {
    fontSize: typography.scale.xs.fontSize,
    fontWeight: typography.fontWeights.semibold,
    color: colors.accent.primary,
  },
});
