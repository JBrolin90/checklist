import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import {
  formatDwellingType,
  formatScheduleRule,
  t,
  type ChecklistTemplateDto,
  type CustomerDto,
  type SiteDto,
  type SiteResolvedChecklistResponseDto,
  type SiteScheduleDto,
  type SupportedLocale,
} from '@checklist/shared';
import { colors, radii, spacing, typography } from '@checklist/ui-design';
import { usePlatformTheme } from '../hooks/usePlatformTheme';
import type { MobileApiClient } from '../services/api-client';
import { CustomerTypeBadge } from './StatusBadge';

export interface CustomerChecklistCardProps {
  api: MobileApiClient;
  locale: SupportedLocale;
  customers: CustomerDto[];
  sites: SiteDto[];
  templates: ChecklistTemplateDto[];
  schedules?: SiteScheduleDto[];
  initialSiteId?: string;
  onUpdated: () => void;
}

export function CustomerChecklistCard({
  api,
  locale,
  customers,
  sites,
  templates,
  schedules = [],
  initialSiteId,
  onUpdated,
}: CustomerChecklistCardProps) {
  const { tokens, cardStyle } = usePlatformTheme();
  const [query, setQuery] = useState('');
  const [activeOnly, setActiveOnly] = useState(true);
  const [selectedSiteId, setSelectedSiteId] = useState(initialSiteId ?? '');
  const [resolved, setResolved] = useState<SiteResolvedChecklistResponseDto | null>(null);
  const [sectionInput, setSectionInput] = useState('');
  const [textInput, setTextInput] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (initialSiteId) setSelectedSiteId(initialSiteId);
  }, [initialSiteId]);

  const custMap = useMemo(() => new Map(customers.map((c) => [c.id, c])), [customers]);
  const activeTemplates = useMemo(() => templates.filter((tpl) => tpl.isActive !== false), [templates]);

  const filteredSites = useMemo(() => {
    const q = query.trim().toLowerCase();
    return sites
      .filter((s) => {
        const cust = s.customerId ? custMap.get(s.customerId) : undefined;
        if (activeOnly && cust && cust.status !== 'active') return false;
        if (!q) return true;
        return `${s.name} ${s.address ?? ''} ${cust?.name ?? ''}`.toLowerCase().includes(q);
      })
      .slice(0, 10);
  }, [sites, custMap, query, activeOnly]);

  const loadResolved = useCallback(async () => {
    if (!selectedSiteId) {
      setResolved(null);
      return;
    }
    setError(null);
    try {
      setResolved(await api.ops.getSiteResolvedChecklist(selectedSiteId));
    } catch (err) {
      setError(err instanceof Error ? err.message : t(locale, 'error.unknownError'));
    }
  }, [api, locale, selectedSiteId]);

  useEffect(() => {
    void loadResolved();
  }, [loadResolved]);

  const selectBaseTemplate = async (templateId: string | null) => {
    if (!selectedSiteId) return;
    await api.ops.updateSite(selectedSiteId, { baseTemplateId: templateId });
    onUpdated();
    await loadResolved();
  };

  const toggleBaseItem = async (baseItemId: string, subtractOverrideId?: string) => {
    if (!selectedSiteId || !resolved?.effectiveTemplate) return;
    if (subtractOverrideId) {
      await api.ops.deleteSiteOverride(subtractOverrideId);
    } else {
      await api.ops.createSiteOverride({
        siteId: selectedSiteId,
        templateId: resolved.effectiveTemplate.id,
        overrideType: 'subtract',
        targetTemplateItemId: baseItemId,
      });
    }
    await loadResolved();
  };

  const addCustomItem = async () => {
    if (!selectedSiteId || !resolved?.effectiveTemplate || !textInput.trim()) return;
    await api.ops.createSiteOverride({
      siteId: selectedSiteId,
      templateId: resolved.effectiveTemplate.id,
      overrideType: 'add',
      sectionName: sectionInput.trim() || null,
      sourceLanguage: locale,
      sourceText: textInput.trim(),
      sortOrder: 1000,
    });
    setSectionInput('');
    setTextInput('');
    await loadResolved();
  };

  const selectedSite = sites.find((s) => s.id === selectedSiteId) ?? null;
  const selectedCustomer = selectedSite?.customerId ? custMap.get(selectedSite.customerId) : undefined;
  const subtractByTarget = new Map(
    (resolved?.overrides ?? [])
      .filter((o) => o.overrideType === 'subtract' && o.targetTemplateItemId)
      .map((o) => [o.targetTemplateItemId!, o.id]),
  );
  const addOverrides = (resolved?.overrides ?? []).filter((o) => o.overrideType === 'add');

  return (
    <View style={[styles.card, cardStyle]}>
      <Text style={styles.title}>{t(locale, 'opsLead.customizeChecklist')}</Text>
      {error ? <Text style={styles.errorText}>{error}</Text> : null}

      <View style={styles.filterRow}>
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder={t(locale, 'premise.searchPlaceholder')}
          placeholderTextColor={colors.text.muted}
          style={[styles.input, styles.searchInput, { minHeight: tokens.minTouchTarget }]}
        />
        <Pressable
          onPress={() => setActiveOnly((prev) => !prev)}
          style={[styles.chip, activeOnly && styles.chipActive, { minHeight: tokens.minTouchTarget }]}
        >
          <Text style={[styles.chipText, activeOnly && styles.chipTextActive]}>
            {t(locale, activeOnly ? 'customer.statusActiveOnly' : 'customer.statusAll')}
          </Text>
        </Pressable>
      </View>

      <View style={styles.chips}>
        {filteredSites.map((site) => {
          const cust = site.customerId ? custMap.get(site.customerId) : undefined;
          const active = site.id === selectedSiteId;
          return (
            <Pressable
              key={site.id}
              onPress={() => setSelectedSiteId(site.id)}
              style={[styles.chip, active && styles.chipActive]}
            >
              <Text style={[styles.chipText, active && styles.chipTextActive]}>
                {cust ? `${cust.name} · ` : `${t(locale, 'premise.unassigned')} · `}
                {site.name}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {selectedSite ? (
        <View style={styles.metaBox}>
          <Text style={styles.metaTitle}>
            {selectedSite.name}
            {selectedCustomer ? ` — ${selectedCustomer.name}` : ''}
          </Text>
          <CustomerTypeBadge
            customerType={selectedCustomer?.customerType}
            isRutEligible={selectedSite.isRutEligible ?? selectedCustomer?.isRutEligible}
            locale={locale}
          />
          {selectedSite.dwellingType || selectedSite.areaSqm ? (
            <Text style={styles.metaSub}>
              {selectedSite.dwellingType ? formatDwellingType(selectedSite.dwellingType, locale) : ''}
              {selectedSite.dwellingType && selectedSite.areaSqm ? ' · ' : ''}
              {selectedSite.areaSqm ? `${selectedSite.areaSqm} m²` : ''}
            </Text>
          ) : null}
          {schedules
            .filter((sc) => sc.siteId === selectedSite.id && sc.isActive)
            .map((sc) => (
              <Text key={sc.id} style={styles.metaSub}>
                {sc.jobTypeName ? `${sc.jobTypeName}: ` : ''}
                {formatScheduleRule(sc, locale)}
              </Text>
            ))}
        </View>
      ) : null}

      {resolved ? (
        <>
          <Text style={styles.label}>{t(locale, 'opsLead.baseChecklist')}</Text>
          <View style={styles.chips}>
            <Pressable
              onPress={() => void selectBaseTemplate(null)}
              style={[styles.chip, !resolved.site.baseTemplateId && styles.chipActive]}
            >
              <Text style={styles.chipText}>Default</Text>
            </Pressable>
            {activeTemplates.map((tpl) => {
              const active = resolved.site.baseTemplateId === tpl.id;
              return (
                <Pressable key={tpl.id} onPress={() => void selectBaseTemplate(tpl.id)} style={[styles.chip, active && styles.chipActive]}>
                  <Text style={[styles.chipText, active && styles.chipTextActive]}>
                    {tpl.translatedName ?? tpl.name}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {resolved.baseItems.map((item) => {
            const excludedId = subtractByTarget.get(item.id);
            return (
              <View key={item.id} style={styles.itemRow}>
                <Text style={[styles.itemText, excludedId ? styles.excludedText : null]}>
                  {item.sectionName ? `[${item.sectionName}] ` : ''}
                  {item.sourceText}
                </Text>
                <Pressable onPress={() => void toggleBaseItem(item.id, excludedId)} style={styles.smallBtn}>
                  <Text style={styles.smallBtnText}>
                    {excludedId ? t(locale, 'opsLead.restoreItem') : t(locale, 'opsLead.subtractItem')}
                  </Text>
                </Pressable>
              </View>
            );
          })}

          {addOverrides.map((ov) => (
            <View key={ov.id} style={styles.itemRow}>
              <Text style={styles.itemText}>
                + {ov.sectionName ? `[${ov.sectionName}] ` : ''}
                {ov.sourceText}
              </Text>
              <Pressable onPress={() => void api.ops.deleteSiteOverride(ov.id).then(loadResolved)} style={styles.smallBtn}>
                <Text style={styles.smallBtnText}>{t(locale, 'common.delete')}</Text>
              </Pressable>
            </View>
          ))}

          <TextInput value={sectionInput} onChangeText={setSectionInput} placeholder={`${t(locale, 'opsLead.sectionName')} (optional)`} placeholderTextColor={colors.text.muted} style={styles.input} />
          <TextInput value={textInput} onChangeText={setTextInput} placeholder={t(locale, 'opsLead.addItem')} placeholderTextColor={colors.text.muted} style={styles.input} />
          <Pressable onPress={() => void addCustomItem()} disabled={!resolved.effectiveTemplate || !textInput.trim()} style={[styles.addBtn, { minHeight: tokens.minTouchTarget }]}>
            <Text style={styles.addBtnText}>{t(locale, 'opsLead.addItem')}</Text>
          </Pressable>
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: spacing[4], gap: spacing[3] },
  title: { fontSize: typography.scale.md.fontSize, fontWeight: typography.fontWeights.bold, color: colors.text.primary },
  label: { fontSize: typography.scale.xs.fontSize, color: colors.text.secondary, fontWeight: typography.fontWeights.semibold },
  errorText: { color: colors.status.danger.fg, fontSize: typography.scale.sm.fontSize },
  filterRow: { flexDirection: 'row', gap: spacing[2], alignItems: 'center' },
  searchInput: { flex: 1 },
  metaBox: { backgroundColor: colors.surface.surfaceSubtle, borderRadius: radii.md, padding: spacing[3], gap: spacing[1] },
  metaTitle: { fontSize: typography.scale.sm.fontSize, fontWeight: typography.fontWeights.semibold, color: colors.text.primary },
  metaSub: { fontSize: typography.scale.xs.fontSize, color: colors.text.secondary },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing[1] },
  chip: { paddingHorizontal: spacing[3], paddingVertical: spacing[1], borderRadius: radii.full, borderWidth: 1, borderColor: colors.border.default, justifyContent: 'center' },
  chipActive: { backgroundColor: colors.accent.primaryMuted, borderColor: colors.accent.primary },
  chipText: { fontSize: typography.scale.xs.fontSize, color: colors.text.secondary },
  chipTextActive: { color: colors.accent.primary, fontWeight: typography.fontWeights.semibold },
  itemRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing[2], paddingVertical: spacing[1] },
  itemText: { flex: 1, fontSize: typography.scale.sm.fontSize, color: colors.text.primary },
  excludedText: { textDecorationLine: 'line-through', color: colors.text.muted },
  smallBtn: { paddingHorizontal: spacing[2], paddingVertical: spacing[1], borderRadius: radii.sm, borderWidth: 1, borderColor: colors.border.default },
  smallBtnText: { fontSize: typography.scale.xs.fontSize, color: colors.accent.primary },
  input: { borderWidth: 1, borderColor: colors.border.default, borderRadius: radii.md, paddingHorizontal: spacing[3], paddingVertical: spacing[2], color: colors.text.primary, backgroundColor: colors.surface.surface },
  addBtn: { backgroundColor: colors.accent.primary, borderRadius: radii.md, justifyContent: 'center', alignItems: 'center' },
  addBtnText: { color: colors.text.inverse, fontWeight: typography.fontWeights.bold, fontSize: typography.scale.sm.fontSize },
});
