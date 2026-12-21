import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import {
  t,
  type CustomerDto,
  type CustomerType,
  type JobTypeDto,
  type SiteDto,
  type SupportedLocale,
} from '@checklist/shared';
import { colors, radii, spacing, typography } from '@checklist/ui-design';
import { usePlatformTheme } from '../hooks/usePlatformTheme';
import type { MobileApiClient } from '../services/api-client';
import { CustomerTypeBadge } from './StatusBadge';

export interface OpsCustomersTabProps {
  api: MobileApiClient;
  locale: SupportedLocale;
  customers: CustomerDto[];
  sites: SiteDto[];
  jobTypes: JobTypeDto[];
  onUpdated: () => void;
  onOpenPremise: (siteId: string) => void;
}

export function OpsCustomersTab({
  api,
  locale,
  customers,
  sites,
  jobTypes,
  onUpdated,
  onOpenPremise,
}: OpsCustomersTabProps) {
  const { tokens, cardStyle } = usePlatformTheme();
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'active' | 'all' | 'inactive'>('active');
  const [typeFilter, setTypeFilter] = useState<'all' | 'private' | 'company'>('all');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [draftType, setDraftType] = useState<CustomerType | null>(null);
  const [draftRut, setDraftRut] = useState<boolean | null>(null);
  const [draftEmail, setDraftEmail] = useState('');
  const [draftPhone, setDraftPhone] = useState('');
  const [draftSignoff, setDraftSignoff] = useState(false);
  const [draftJobTypeId, setDraftJobTypeId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const sitesByCustomer = useMemo(() => {
    const map = new Map<string, SiteDto[]>();
    for (const s of sites) {
      if (!s.customerId) continue;
      const list = map.get(s.customerId) ?? [];
      list.push(s);
      map.set(s.customerId, list);
    }
    return map;
  }, [sites]);

  const activeJobTypes = useMemo(() => jobTypes.filter((j) => j.isActive), [jobTypes]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return customers
      .filter((c) => {
        if (statusFilter === 'active' && c.status !== 'active') return false;
        if (statusFilter === 'inactive' && c.status !== 'inactive') return false;
        if (typeFilter !== 'all' && c.customerType !== typeFilter) return false;
        if (!q) return true;
        return `${c.name} ${c.email ?? ''} ${c.phone ?? ''} ${c.customerType ?? ''}`.toLowerCase().includes(q);
      })
      .sort((a, b) => a.name.localeCompare(b.name, 'sv'));
  }, [customers, query, statusFilter, typeFilter]);

  const toggleExpand = (c: CustomerDto) => {
    if (expandedId === c.id) {
      setExpandedId(null);
      return;
    }
    setExpandedId(c.id);
    setDraftType(c.customerType ?? null);
    setDraftRut(c.isRutEligible ?? null);
    setDraftEmail(c.email ?? '');
    setDraftPhone(c.phone ?? '');
    setDraftSignoff(Boolean(c.defaultRequiresSignoff));
    setDraftJobTypeId(c.defaultJobTypeId ?? null);
    setError(null);
  };

  const handleSave = async (customerId: string) => {
    setSaving(true);
    setError(null);
    try {
      await api.ops.updateCustomer(customerId, {
        customerType: draftType,
        isRutEligible: draftRut,
        email: draftEmail.trim() || null,
        phone: draftPhone.trim() || null,
        defaultRequiresSignoff: draftSignoff,
        defaultJobTypeId: draftJobTypeId,
      });
      setExpandedId(null);
      onUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : t(locale, 'error.unknownError'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={[styles.card, cardStyle]}>
      <Text style={styles.title}>
        {t(locale, 'customer.directory')} ({filtered.length}/{customers.length})
      </Text>
      <TextInput
        value={query}
        onChangeText={setQuery}
        placeholder={t(locale, 'customer.searchPlaceholder')}
        placeholderTextColor={colors.text.muted}
        style={[styles.input, { minHeight: tokens.minTouchTarget }]}
      />
      <View style={styles.chipRow}>
        {(['active', 'all', 'inactive'] as const).map((s) => (
          <Pressable key={s} onPress={() => setStatusFilter(s)} style={[styles.chip, statusFilter === s && styles.chipActive]}>
            <Text style={[styles.chipText, statusFilter === s && styles.chipTextActive]}>
              {t(locale, s === 'active' ? 'customer.statusActiveOnly' : s === 'all' ? 'customer.statusAll' : 'customer.statusInactiveOnly')}
            </Text>
          </Pressable>
        ))}
        {(['all', 'private', 'company'] as const).map((ct) => (
          <Pressable key={ct} onPress={() => setTypeFilter(ct)} style={[styles.chip, typeFilter === ct && styles.chipActive]}>
            <Text style={[styles.chipText, typeFilter === ct && styles.chipTextActive]}>
              {t(locale, ct === 'all' ? 'customer.typeAll' : ct === 'private' ? 'opsLead.customerPrivate' : 'opsLead.customerCompany')}
            </Text>
          </Pressable>
        ))}
      </View>

      {filtered.length === 0 ? (
        <Text style={styles.muted}>{t(locale, 'common.empty')}</Text>
      ) : (
        filtered.slice(0, 40).map((c) => {
          const linked = sitesByCustomer.get(c.id) ?? [];
          const isOpen = expandedId === c.id;
          return (
            <View key={c.id} style={styles.row}>
              <Pressable onPress={() => toggleExpand(c)} style={styles.rowHeader}>
                <View style={styles.rowInfo}>
                  <Text style={styles.rowName}>{c.name}</Text>
                  <Text style={styles.muted}>
                    {c.status} · {t(locale, 'customer.colPremises')}: {linked.length}
                    {c.email ? ` · ${c.email}` : ''}
                  </Text>
                  <CustomerTypeBadge customerType={c.customerType} isRutEligible={c.isRutEligible} locale={locale} />
                </View>
                <Text style={styles.chevron}>{isOpen ? '▾' : '▸'}</Text>
              </Pressable>

              {isOpen ? (
                <View style={styles.editor}>
                  {error ? <Text style={styles.errorText}>{error}</Text> : null}
                  <Text style={styles.subLabel}>{t(locale, 'customer.colType')}</Text>
                  <View style={styles.chipRow}>
                    {(['private', 'company'] as CustomerType[]).map((ct) => (
                      <Pressable key={ct} onPress={() => setDraftType(ct)} style={[styles.chip, draftType === ct && styles.chipActive]}>
                        <Text style={[styles.chipText, draftType === ct && styles.chipTextActive]}>
                          {t(locale, ct === 'private' ? 'opsLead.customerPrivate' : 'opsLead.customerCompany')}
                        </Text>
                      </Pressable>
                    ))}
                  </View>

                  <Text style={styles.subLabel}>{t(locale, 'customer.colRut')}</Text>
                  <View style={styles.chipRow}>
                    {([null, true, false] as const).map((val) => (
                      <Pressable key={String(val)} onPress={() => setDraftRut(val)} style={[styles.chip, draftRut === val && styles.chipActive]}>
                        <Text style={[styles.chipText, draftRut === val && styles.chipTextActive]}>
                          {val === null ? t(locale, 'site.inherit') : val ? 'Yes' : 'No'}
                        </Text>
                      </Pressable>
                    ))}
                  </View>

                  <TextInput style={styles.input} placeholder={t(locale, 'employee.email')} placeholderTextColor={colors.text.muted} autoCapitalize="none" value={draftEmail} onChangeText={setDraftEmail} />
                  <TextInput style={styles.input} placeholder={t(locale, 'employee.phone')} placeholderTextColor={colors.text.muted} value={draftPhone} onChangeText={setDraftPhone} />

                  <Pressable onPress={() => setDraftSignoff((v) => !v)} style={[styles.chip, draftSignoff && styles.chipActive]}>
                    <Text style={[styles.chipText, draftSignoff && styles.chipTextActive]}>
                      {t(locale, 'customer.defaultSignoff')}: {draftSignoff ? '✓' : '—'}
                    </Text>
                  </Pressable>

                  <Text style={styles.subLabel}>{t(locale, 'customer.defaultJobType')}</Text>
                  <View style={styles.chipRow}>
                    <Pressable onPress={() => setDraftJobTypeId(null)} style={[styles.chip, draftJobTypeId === null && styles.chipActive]}>
                      <Text style={[styles.chipText, draftJobTypeId === null && styles.chipTextActive]}>{t(locale, 'employee.none')}</Text>
                    </Pressable>
                    {activeJobTypes.map((jt) => (
                      <Pressable key={jt.id} onPress={() => setDraftJobTypeId(jt.id)} style={[styles.chip, draftJobTypeId === jt.id && styles.chipActive]}>
                        <Text style={[styles.chipText, draftJobTypeId === jt.id && styles.chipTextActive]}>{jt.translatedName ?? jt.name}</Text>
                      </Pressable>
                    ))}
                  </View>

                  {linked.length > 0 ? (
                    <View style={styles.premiseList}>
                      <Text style={styles.subLabel}>{t(locale, 'customer.linkedPremises')}</Text>
                      {linked.map((s) => (
                        <View key={s.id} style={styles.premiseRow}>
                          <Text style={styles.premiseName} numberOfLines={1}>{s.name}</Text>
                          <Pressable onPress={() => onOpenPremise(s.id)} style={styles.smallBtn}>
                            <Text style={styles.smallBtnText}>{t(locale, 'customer.customize')}</Text>
                          </Pressable>
                        </View>
                      ))}
                    </View>
                  ) : null}

                  <Pressable onPress={() => void handleSave(c.id)} disabled={saving} style={[styles.saveBtn, { minHeight: tokens.minTouchTarget }]}>
                    <Text style={styles.saveText}>{saving ? t(locale, 'common.loading') : t(locale, 'common.save')}</Text>
                  </Pressable>
                </View>
              ) : null}
            </View>
          );
        })
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: spacing[4], gap: spacing[3] },
  title: { fontSize: typography.scale.md.fontSize, fontWeight: typography.fontWeights.bold, color: colors.text.primary },
  subLabel: { fontSize: typography.scale.xs.fontSize, fontWeight: typography.fontWeights.semibold, color: colors.text.secondary },
  muted: { fontSize: typography.scale.xs.fontSize, color: colors.text.muted },
  errorText: { fontSize: typography.scale.xs.fontSize, color: colors.status.danger.fg },
  input: { borderWidth: 1, borderColor: colors.border.default, borderRadius: radii.md, paddingHorizontal: spacing[3], paddingVertical: spacing[1], color: colors.text.primary, backgroundColor: colors.surface.surface, fontSize: typography.scale.sm.fontSize },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing[1] },
  chip: { borderWidth: 1, borderColor: colors.border.default, backgroundColor: colors.surface.surfaceSubtle, borderRadius: radii.full, paddingHorizontal: spacing[2], paddingVertical: 4, alignSelf: 'flex-start' },
  chipActive: { borderColor: colors.accent.primary, backgroundColor: colors.accent.primarySoft },
  chipText: { fontSize: typography.scale.xs.fontSize, color: colors.text.secondary },
  chipTextActive: { color: colors.accent.primary, fontWeight: typography.fontWeights.semibold },
  row: { borderTopWidth: 1, borderTopColor: colors.border.subtle, paddingTop: spacing[2], gap: spacing[2] },
  rowHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing[2] },
  rowInfo: { flex: 1, gap: 4 },
  rowName: { fontSize: typography.scale.sm.fontSize, fontWeight: typography.fontWeights.semibold, color: colors.text.primary },
  chevron: { color: colors.text.muted, fontSize: typography.scale.md.fontSize },
  editor: { backgroundColor: colors.surface.surfaceSubtle, borderRadius: radii.md, padding: spacing[3], gap: spacing[2] },
  premiseList: { gap: spacing[1] },
  premiseRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing[2] },
  premiseName: { flex: 1, fontSize: typography.scale.xs.fontSize, color: colors.text.primary },
  smallBtn: { borderWidth: 1, borderColor: colors.accent.primary, borderRadius: radii.sm, paddingHorizontal: spacing[2], paddingVertical: 3 },
  smallBtnText: { fontSize: typography.scale.xs.fontSize, color: colors.accent.primary, fontWeight: typography.fontWeights.semibold },
  saveBtn: { backgroundColor: colors.accent.primary, borderRadius: radii.md, justifyContent: 'center', alignItems: 'center' },
  saveText: { color: colors.text.inverse, fontWeight: typography.fontWeights.bold, fontSize: typography.scale.sm.fontSize },
});
