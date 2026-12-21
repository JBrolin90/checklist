import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { t, type SupportedLocale } from '@checklist/shared';
import { colors, radii, spacing, typography } from '@checklist/ui-design';
import { usePlatformTheme } from '../hooks/usePlatformTheme';
import type { MobileApiClient } from '../services/api-client';
import type { RetentionRunSummary } from '../services/types';

export interface SysAdminSettingsCardProps {
  api: MobileApiClient;
  locale: SupportedLocale;
  busyAction: string | null;
  retentionResult: RetentionRunSummary | null;
  onRunRetention: (dryRun: boolean) => Promise<void>;
  onError: (msg: string) => void;
}

export function SysAdminSettingsCard({
  api,
  locale,
  busyAction,
  retentionResult,
  onRunRetention,
  onError,
}: SysAdminSettingsCardProps) {
  const { tokens, cardStyle } = usePlatformTheme();
  const [baseline, setBaseline] = useState('2');
  const [perOccupant, setPerOccupant] = useState('5');
  const [perPet, setPerPet] = useState('10');
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    void api.admin
      .getDurationSettings()
      .then((res) => {
        setBaseline(String(res.settings.baselineOccupants));
        setPerOccupant(String(res.settings.extraMinutesPerOccupant));
        setPerPet(String(res.settings.extraMinutesPerPet));
      })
      .catch(() => undefined);
  }, [api]);

  const handleSaveDuration = async () => {
    setSaved(false);
    try {
      await api.admin.updateDurationSettings({
        baselineOccupants: Math.max(0, Number(baseline) || 0),
        extraMinutesPerOccupant: Math.max(0, Number(perOccupant) || 0),
        extraMinutesPerPet: Math.max(0, Number(perPet) || 0),
      });
      setSaved(true);
    } catch (err) {
      onError(err instanceof Error ? err.message : t(locale, 'error.unknownError'));
    }
  };

  return (
    <View style={styles.stack}>
      <View style={[styles.card, cardStyle]}>
        <Text style={styles.title}>{t(locale, 'admin.durationDefaults')}</Text>
        <View style={styles.row3}>
          <View style={styles.col}>
            <Text style={styles.label}>{t(locale, 'admin.baselineOccupants')}</Text>
            <TextInput style={styles.input} value={baseline} onChangeText={setBaseline} keyboardType="number-pad" />
          </View>
          <View style={styles.col}>
            <Text style={styles.label}>{t(locale, 'admin.extraMinPerOccupant')}</Text>
            <TextInput style={styles.input} value={perOccupant} onChangeText={setPerOccupant} keyboardType="number-pad" />
          </View>
          <View style={styles.col}>
            <Text style={styles.label}>{t(locale, 'admin.extraMinPerPet')}</Text>
            <TextInput style={styles.input} value={perPet} onChangeText={setPerPet} keyboardType="number-pad" />
          </View>
        </View>
        {saved ? <Text style={styles.okText}>{t(locale, 'admin.settingsSaved')}</Text> : null}
        <Pressable onPress={() => void handleSaveDuration()} style={[styles.primaryBtn, { minHeight: tokens.minTouchTarget }]}>
          <Text style={styles.primaryBtnText}>{t(locale, 'common.save')}</Text>
        </Pressable>
      </View>

      <View style={[styles.card, cardStyle]}>
        <Text style={styles.title}>{t(locale, 'admin.runRetention')}</Text>
        <View style={styles.btnRow}>
          <Pressable
            onPress={() => void onRunRetention(true)}
            disabled={busyAction !== null}
            style={[styles.secondaryBtn, { minHeight: tokens.minTouchTarget }]}
          >
            <Text style={styles.secondaryBtnText}>{t(locale, 'admin.retentionDryRun')}</Text>
          </Pressable>
          <Pressable
            onPress={() => void onRunRetention(false)}
            disabled={busyAction !== null}
            style={[styles.dangerBtn, { minHeight: tokens.minTouchTarget }]}
          >
            <Text style={styles.primaryBtnText}>{t(locale, 'admin.runRetention')}</Text>
          </Pressable>
        </View>
        {retentionResult ? (
          <Text style={styles.muted}>
            dryRun={String(retentionResult.dryRun)} · warned={retentionResult.warnedCustomerIds.length} · inactivated={retentionResult.inactivatedCustomerIds.length} · purged={retentionResult.purgedCustomerIds.length} · photos={retentionResult.deletedPhotoCount}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: spacing[3] },
  card: { padding: spacing[4], gap: spacing[2] },
  title: { fontSize: typography.scale.md.fontSize, fontWeight: typography.fontWeights.bold, color: colors.text.primary },
  label: { fontSize: typography.scale.xs.fontSize, color: colors.text.secondary },
  muted: { fontSize: typography.scale.xs.fontSize, color: colors.text.muted },
  okText: { fontSize: typography.scale.xs.fontSize, color: colors.status.completed.fg, fontWeight: typography.fontWeights.semibold },
  row3: { flexDirection: 'row', gap: spacing[2] },
  col: { flex: 1, gap: 4 },
  input: { borderWidth: 1, borderColor: colors.border.default, borderRadius: radii.md, paddingHorizontal: spacing[2], paddingVertical: spacing[1], color: colors.text.primary, backgroundColor: colors.surface.surface, fontSize: typography.scale.sm.fontSize },
  btnRow: { flexDirection: 'row', gap: spacing[2] },
  primaryBtn: { flex: 1, backgroundColor: colors.accent.primary, borderRadius: radii.md, justifyContent: 'center', alignItems: 'center' },
  dangerBtn: { flex: 1, backgroundColor: colors.status.danger.solid, borderRadius: radii.md, justifyContent: 'center', alignItems: 'center' },
  primaryBtnText: { color: colors.text.inverse, fontWeight: typography.fontWeights.semibold, fontSize: typography.scale.xs.fontSize },
  secondaryBtn: { flex: 1, borderWidth: 1, borderColor: colors.border.default, backgroundColor: colors.surface.surfaceSubtle, borderRadius: radii.md, justifyContent: 'center', alignItems: 'center' },
  secondaryBtnText: { color: colors.text.primary, fontWeight: typography.fontWeights.semibold, fontSize: typography.scale.xs.fontSize },
});
