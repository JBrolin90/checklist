import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import {
  t,
  type ChecklistTemplateDto,
  type CustomerDto,
  type SiteDto,
  type SiteResolvedChecklistResponseDto,
  type SupportedLocale,
} from '@checklist/shared';
import { colors, radii, spacing, typography } from '@checklist/ui-design';
import { usePlatformTheme } from '../hooks/usePlatformTheme';
import type { MobileApiClient } from '../services/api-client';

export interface CustomerChecklistCardProps {
  api: MobileApiClient;
  locale: SupportedLocale;
  customers: CustomerDto[];
  sites: SiteDto[];
  templates: ChecklistTemplateDto[];
  onUpdated: () => void;
}

export function CustomerChecklistCard({
  api,
  locale,
  customers,
  sites,
  templates,
  onUpdated,
}: CustomerChecklistCardProps) {
  const { tokens, cardStyle } = usePlatformTheme();
  const [selectedSiteId, setSelectedSiteId] = useState(sites[0]?.id ?? '');
  const [resolved, setResolved] = useState<SiteResolvedChecklistResponseDto | null>(null);
  const [sectionInput, setSectionInput] = useState('');
  const [textInput, setTextInput] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!selectedSiteId && sites[0]?.id) setSelectedSiteId(sites[0].id);
  }, [selectedSiteId, sites]);

  const loadResolved = useCallback(async () => {
    if (!selectedSiteId) return;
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

  const custMap = new Map(customers.map((c) => [c.id, c]));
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

      <View style={styles.chips}>
        {sites.map((site) => (
          <Pressable
            key={site.id}
            onPress={() => setSelectedSiteId(site.id)}
            style={[
              styles.chip,
              site.id === selectedSiteId && styles.chipActive,
              { minHeight: tokens.minTouchTarget },
            ]}
          >
            <Text style={[styles.chipText, site.id === selectedSiteId && styles.chipTextActive]}>
              {(site.customerId ? custMap.get(site.customerId)?.name : undefined) ?? ''} · {site.name}
            </Text>
          </Pressable>
        ))}
      </View>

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
            {templates.map((tpl) => {
              const active = resolved.site.baseTemplateId === tpl.id;
              return (
                <Pressable
                  key={tpl.id}
                  onPress={() => void selectBaseTemplate(tpl.id)}
                  style={[styles.chip, active && styles.chipActive]}
                >
                  <Text style={[styles.chipText, active && styles.chipTextActive]}>{tpl.name}</Text>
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
                <Pressable
                  onPress={() => void toggleBaseItem(item.id, excludedId)}
                  style={styles.smallBtn}
                >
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
              <Pressable
                onPress={() => void api.ops.deleteSiteOverride(ov.id).then(loadResolved)}
                style={styles.smallBtn}
              >
                <Text style={styles.smallBtnText}>{t(locale, 'common.delete')}</Text>
              </Pressable>
            </View>
          ))}

          <TextInput
            value={sectionInput}
            onChangeText={setSectionInput}
            placeholder={`${t(locale, 'opsLead.sectionName')} (optional)`}
            placeholderTextColor={colors.text.muted}
            style={styles.input}
          />
          <TextInput
            value={textInput}
            onChangeText={setTextInput}
            placeholder={t(locale, 'opsLead.addItem')}
            placeholderTextColor={colors.text.muted}
            style={styles.input}
          />
          <Pressable
            onPress={() => void addCustomItem()}
            disabled={!resolved.effectiveTemplate || !textInput.trim()}
            style={[styles.addBtn, { minHeight: tokens.minTouchTarget }]}
          >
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
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing[2] },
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
