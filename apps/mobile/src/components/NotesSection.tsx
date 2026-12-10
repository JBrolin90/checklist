import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { t, type JobNoteDto, type SupportedLocale } from '@checklist/shared';
import { colors, radii, spacing, typography } from '@checklist/ui-design';
import { usePlatformTheme } from '../hooks/usePlatformTheme';

export interface NotesSectionProps {
  notes: readonly JobNoteDto[];
  locale: SupportedLocale;
  editable?: boolean;
  targetItemLabel?: string | null;
  onClearTargetItem?: () => void;
  onSubmitNote?: (text: string) => Promise<void>;
}

export function NotesSection({
  notes,
  locale,
  editable = false,
  targetItemLabel,
  onClearTargetItem,
  onSubmitNote,
}: NotesSectionProps) {
  const { tokens, cardStyle } = usePlatformTheme();
  const [draft, setDraft] = useState('');
  const [saving, setSaving] = useState(false);
  const [showOriginalIds, setShowOriginalIds] = useState<Record<string, boolean>>({});

  const toggleOriginal = (noteId: string) => {
    setShowOriginalIds((prev) => ({ ...prev, [noteId]: !prev[noteId] }));
  };

  const handleAdd = async () => {
    const trimmed = draft.trim();
    if (!trimmed || !onSubmitNote) return;
    setSaving(true);
    try {
      await onSubmitNote(trimmed);
      setDraft('');
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={[styles.container, cardStyle]}>
      <Text style={[styles.title, { fontFamily: tokens.fontFamily }]}>
        {t(locale, 'customer.notes')} ({notes.length})
      </Text>

      {editable && onSubmitNote ? (
        <View style={styles.form}>
          {targetItemLabel ? (
            <View style={styles.targetChip}>
              <Text numberOfLines={1} style={styles.targetChipText}>
                {targetItemLabel}
              </Text>
              {onClearTargetItem ? (
                <Pressable onPress={onClearTargetItem}>
                  <Text style={styles.clearChip}>✕</Text>
                </Pressable>
              ) : null}
            </View>
          ) : null}
          <TextInput
            value={draft}
            onChangeText={setDraft}
            placeholder={t(locale, 'employee.notePlaceholder')}
            multiline
            style={[styles.input, { minHeight: tokens.minTouchTarget }]}
          />
          <Pressable
            onPress={() => void handleAdd()}
            disabled={saving || draft.trim().length === 0}
            style={[
              styles.addBtn,
              { minHeight: tokens.minTouchTarget },
              (saving || draft.trim().length === 0) && styles.btnDisabled,
            ]}
          >
            <Text style={styles.addBtnText}>
              {saving ? t(locale, 'common.loading') : t(locale, 'employee.addNote')}
            </Text>
          </Pressable>
        </View>
      ) : null}

      {notes.length === 0 ? (
        <Text style={styles.empty}>{t(locale, 'common.empty')}</Text>
      ) : (
        <View style={styles.list}>
          {notes.map((note) => {
            const hasDistinctTranslation =
              Boolean(note.translatedText) && note.translatedText !== note.originalText;
            const showingOriginal = Boolean(showOriginalIds[note.id]);
            const bodyText =
              showingOriginal || !note.translatedText ? note.originalText : note.translatedText;
            const untranslated = note.translated === false && note.sourceLanguage !== locale;

            return (
              <View key={note.id} style={styles.noteCard}>
                <Text style={styles.noteText}>{bodyText}</Text>
                <View style={styles.metaRow}>
                  <Text style={styles.metaText}>
                    {note.sourceLanguage.toUpperCase()} · {new Date(note.createdAt).toLocaleTimeString()}
                  </Text>
                  {hasDistinctTranslation ? (
                    <Pressable
                      onPress={() => toggleOriginal(note.id)}
                      style={[styles.toggleBtn, { minHeight: tokens.minTouchTarget }]}
                    >
                      <Text style={styles.toggleText}>
                        {showingOriginal
                          ? t(locale, 'customer.showTranslated')
                          : t(locale, 'customer.showOriginal')}
                      </Text>
                    </Pressable>
                  ) : null}
                </View>
                {untranslated ? (
                  <Text style={styles.untranslated}>{t(locale, 'customer.untranslatedIndicator')}</Text>
                ) : null}
              </View>
            );
          })}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { padding: spacing[4], gap: spacing[3] },
  title: { fontSize: typography.scale.md.fontSize, fontWeight: typography.fontWeights.bold, color: colors.text.primary },
  form: { gap: spacing[2] },
  targetChip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.accent.primaryMuted,
    borderColor: colors.accent.primarySoft,
    borderWidth: 1,
    borderRadius: radii.sm,
    paddingHorizontal: spacing[2],
    paddingVertical: spacing[1],
  },
  targetChipText: { flex: 1, fontSize: typography.scale.xs.fontSize, color: colors.accent.primary },
  clearChip: { color: colors.accent.primary, fontWeight: typography.fontWeights.bold, paddingLeft: spacing[2] },
  input: {
    borderWidth: 1,
    borderColor: colors.border.default,
    borderRadius: radii.md,
    padding: spacing[3],
    fontSize: typography.scale.sm.fontSize,
    color: colors.text.primary,
    backgroundColor: colors.surface.surface,
  },
  addBtn: {
    backgroundColor: colors.accent.primary,
    borderRadius: radii.md,
    justifyContent: 'center',
    alignItems: 'center',
  },
  btnDisabled: { opacity: 0.5 },
  addBtnText: { color: colors.text.inverse, fontWeight: typography.fontWeights.semibold, fontSize: typography.scale.sm.fontSize },
  empty: { color: colors.text.muted, fontSize: typography.scale.sm.fontSize },
  list: { gap: spacing[2] },
  noteCard: {
    backgroundColor: colors.surface.surfaceSubtle,
    borderRadius: radii.md,
    padding: spacing[3],
    gap: spacing[1],
  },
  noteText: { color: colors.text.primary, fontSize: typography.scale.sm.fontSize, lineHeight: 20 },
  metaRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  metaText: { color: colors.text.muted, fontSize: typography.scale.xs.fontSize },
  toggleBtn: { justifyContent: 'center', paddingHorizontal: spacing[2] },
  toggleText: { color: colors.text.link, fontSize: typography.scale.xs.fontSize, fontWeight: typography.fontWeights.semibold },
  untranslated: { color: colors.status.warning.fg, fontSize: typography.scale.xs.fontSize },
});
