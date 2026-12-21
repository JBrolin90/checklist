import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import {
  formatSekFromOre,
  t,
  type CatalogItemDto,
  type ChecklistTemplateDto,
  type JobTypeDto,
  type RoomBlockDto,
  type SupportedLocale,
} from '@checklist/shared';
import { colors, radii, spacing, typography } from '@checklist/ui-design';
import { usePlatformTheme } from '../hooks/usePlatformTheme';
import type { MobileApiClient } from '../services/api-client';

type LibrarySubTab = 'items' | 'rooms' | 'premises' | 'jobTypes';

export interface OpsLibraryTabProps {
  api: MobileApiClient;
  locale: SupportedLocale;
  templates: ChecklistTemplateDto[];
  jobTypes: JobTypeDto[];
}

export function OpsLibraryTab({ api, locale, templates, jobTypes }: OpsLibraryTabProps) {
  const { tokens, cardStyle } = usePlatformTheme();
  const [subTab, setSubTab] = useState<LibrarySubTab>('items');
  const [query, setQuery] = useState('');
  const [items, setItems] = useState<CatalogItemDto[]>([]);
  const [roomBlocks, setRoomBlocks] = useState<RoomBlockDto[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadLibrary = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [itemsRes, rbRes] = await Promise.all([
        api.ops.listCatalogItems('cache'),
        api.ops.listRoomBlocks(),
      ]);
      setItems(itemsRes.items);
      setRoomBlocks(rbRes.roomBlocks);
    } catch (err) {
      setError(err instanceof Error ? err.message : t(locale, 'error.unknownError'));
    } finally {
      setLoading(false);
    }
  }, [api, locale]);

  useEffect(() => {
    void loadLibrary();
  }, [loadLibrary]);

  const q = query.trim().toLowerCase();
  const filteredItems = useMemo(
    () =>
      items.filter(
        (i) => i.isActive && (!q || `${i.translatedText ?? i.sourceText} ${i.code}`.toLowerCase().includes(q)),
      ),
    [items, q],
  );
  const filteredRooms = useMemo(
    () =>
      roomBlocks.filter(
        (r) => r.isActive && (!q || `${r.translatedName ?? r.name} ${r.code} ${r.category}`.toLowerCase().includes(q)),
      ),
    [roomBlocks, q],
  );
  const filteredTemplates = useMemo(
    () =>
      templates.filter(
        (tpl) => tpl.isActive !== false && (!q || `${tpl.translatedName ?? tpl.name} ${tpl.category ?? ''}`.toLowerCase().includes(q)),
      ),
    [templates, q],
  );
  const filteredJobTypes = useMemo(
    () =>
      jobTypes.filter(
        (jt) => jt.isActive && (!q || `${jt.translatedName ?? jt.name} ${jt.code} ${jt.category ?? ''}`.toLowerCase().includes(q)),
      ),
    [jobTypes, q],
  );

  const subTabs: Array<{ id: LibrarySubTab; label: string }> = [
    { id: 'items', label: `${t(locale, 'library.items')} (${filteredItems.length})` },
    { id: 'rooms', label: `${t(locale, 'library.roomTypes')} (${filteredRooms.length})` },
    { id: 'premises', label: `${t(locale, 'library.premiseTypes')} (${filteredTemplates.length})` },
    { id: 'jobTypes', label: `${t(locale, 'library.jobTypes')} (${filteredJobTypes.length})` },
  ];

  return (
    <View style={[styles.card, cardStyle]}>
      <View style={styles.headerRow}>
        <Text style={styles.title}>{t(locale, 'nav.library')}</Text>
        <Pressable onPress={() => void loadLibrary()} style={styles.refreshBtn}>
          <Text style={styles.linkText}>{t(locale, 'customer.refreshNow')}</Text>
        </Pressable>
      </View>

      <View style={styles.chipRow}>
        {subTabs.map((st) => (
          <Pressable key={st.id} onPress={() => setSubTab(st.id)} style={[styles.chip, subTab === st.id && styles.chipActive]}>
            <Text style={[styles.chipText, subTab === st.id && styles.chipTextActive]}>{st.label}</Text>
          </Pressable>
        ))}
      </View>

      <TextInput
        value={query}
        onChangeText={setQuery}
        placeholder={t(locale, 'library.searchItemsToAdd')}
        placeholderTextColor={colors.text.muted}
        style={[styles.input, { minHeight: tokens.minTouchTarget }]}
      />

      {error ? <Text style={styles.errorText}>{error}</Text> : null}
      {loading ? <ActivityIndicator color={colors.accent.primary} /> : null}

      {subTab === 'items'
        ? filteredItems.slice(0, 50).map((item) => (
            <View key={item.id} style={styles.row}>
              <Text style={styles.rowName}>{item.translatedText ?? item.sourceText}</Text>
              <Text style={styles.muted}>
                {item.code} · {item.estimatedMinutes}m · {item.frequencyType}
                {item.isRutEligible ? ' · RUT' : ''}
                {item.customerBookable ? ` · ${t(locale, 'library.customerBookable')}` : ''}
                {item.defaultPriceOre > 0 ? ` · ${formatSekFromOre(item.defaultPriceOre)}` : ''}
              </Text>
            </View>
          ))
        : subTab === 'rooms'
          ? filteredRooms.map((rb) => (
              <View key={rb.id} style={styles.row}>
                <Text style={styles.rowName}>{rb.translatedName ?? rb.name}</Text>
                <Text style={styles.muted}>
                  {rb.code} · {rb.category} · {rb.baseMinutes}m
                  {rb.linkedItemCount !== undefined ? ` · ${rb.linkedItemCount} items` : ''}
                  {rb.parentRoomBlockId ? ` · ${t(locale, 'library.inheritedFrom')}` : ''}
                </Text>
              </View>
            ))
          : subTab === 'premises'
            ? filteredTemplates.map((tpl) => (
                <View key={tpl.id} style={styles.row}>
                  <Text style={styles.rowName}>{tpl.translatedName ?? tpl.name}</Text>
                  <Text style={styles.muted}>
                    {tpl.category ?? '—'}
                    {tpl.blockCount !== undefined ? ` · ${tpl.blockCount} blocks` : ''}
                  </Text>
                </View>
              ))
            : filteredJobTypes.map((jt) => (
                <View key={jt.id} style={styles.row}>
                  <Text style={styles.rowName}>{jt.translatedName ?? jt.name}</Text>
                  <Text style={styles.muted}>
                    {jt.code} · {jt.category ?? '—'}
                    {jt.defaultHourlyRateOre ? ` · ${formatSekFromOre(jt.defaultHourlyRateOre)}/h` : ''}
                    {jt.defaultPerSqmRateOre ? ` · ${formatSekFromOre(jt.defaultPerSqmRateOre)}/m²` : ''}
                    {jt.defaultIsRutEligible ? ' · RUT' : ''}
                  </Text>
                  {jt.aliases && jt.aliases.length > 0 ? (
                    <Text style={styles.muted}>{t(locale, 'jobType.aliasesShort')} {jt.aliases.join(', ')}</Text>
                  ) : null}
                </View>
              ))}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: spacing[4], gap: spacing[3] },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { fontSize: typography.scale.md.fontSize, fontWeight: typography.fontWeights.bold, color: colors.text.primary },
  refreshBtn: { paddingHorizontal: spacing[2], paddingVertical: spacing[1] },
  linkText: { fontSize: typography.scale.xs.fontSize, fontWeight: typography.fontWeights.semibold, color: colors.text.link },
  muted: { fontSize: typography.scale.xs.fontSize, color: colors.text.muted },
  errorText: { fontSize: typography.scale.xs.fontSize, color: colors.status.danger.fg },
  input: { borderWidth: 1, borderColor: colors.border.default, borderRadius: radii.md, paddingHorizontal: spacing[3], paddingVertical: spacing[1], color: colors.text.primary, backgroundColor: colors.surface.surface, fontSize: typography.scale.sm.fontSize },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing[1] },
  chip: { borderWidth: 1, borderColor: colors.border.default, backgroundColor: colors.surface.surfaceSubtle, borderRadius: radii.full, paddingHorizontal: spacing[2], paddingVertical: 4 },
  chipActive: { borderColor: colors.accent.primary, backgroundColor: colors.accent.primarySoft },
  chipText: { fontSize: typography.scale.xs.fontSize, color: colors.text.secondary },
  chipTextActive: { color: colors.accent.primary, fontWeight: typography.fontWeights.semibold },
  row: { borderTopWidth: 1, borderTopColor: colors.border.subtle, paddingTop: spacing[2], gap: 2 },
  rowName: { fontSize: typography.scale.sm.fontSize, fontWeight: typography.fontWeights.semibold, color: colors.text.primary },
});
