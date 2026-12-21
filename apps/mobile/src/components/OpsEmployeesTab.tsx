import React, { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import {
  t,
  type EmployeeCustomerSummaryDto,
  type EmployeeRecordDto,
  type SupportedLocale,
  type UserDto,
} from '@checklist/shared';
import { colors, radii, spacing, typography } from '@checklist/ui-design';
import { usePlatformTheme } from '../hooks/usePlatformTheme';
import type { MobileApiClient } from '../services/api-client';

export interface OpsEmployeesTabProps {
  api: MobileApiClient;
  locale: SupportedLocale;
  employees: EmployeeRecordDto[];
  users: UserDto[];
  onUpdated: () => void;
}

export function OpsEmployeesTab({
  api,
  locale,
  employees,
  users,
  onUpdated,
}: OpsEmployeesTabProps) {
  const { tokens, cardStyle } = usePlatformTheme();
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'active' | 'all' | 'inactive'>('active');
  const [sortBy, setSortBy] = useState<'lastJob' | 'name' | 'hours'>('lastJob');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [empCustomers, setEmpCustomers] = useState<Record<string, EmployeeCustomerSummaryDto[]>>({});
  const [loadingCustId, setLoadingCustId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState('');
  const [draftEmail, setDraftEmail] = useState('');
  const [draftPhone, setDraftPhone] = useState('');
  const [draftActive, setDraftActive] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const userByEmpId = useMemo(() => {
    const map = new Map<string, UserDto>();
    for (const u of users) {
      if (u.employeeId) map.set(u.employeeId, u);
    }
    return map;
  }, [users]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = employees.filter((e) => {
      if (statusFilter === 'active' && !e.isActive) return false;
      if (statusFilter === 'inactive' && e.isActive) return false;
      if (!q) return true;
      const acct = userByEmpId.get(e.id)?.username ?? '';
      return `${e.displayName} ${e.email ?? ''} ${e.phone ?? ''} ${acct}`.toLowerCase().includes(q);
    });
    list.sort((a, b) => {
      if (sortBy === 'name') return a.displayName.localeCompare(b.displayName, 'sv');
      if (sortBy === 'hours') return (b.hoursPerMonth ?? 0) - (a.hoursPerMonth ?? 0);
      return (b.lastJobDate ?? '').localeCompare(a.lastJobDate ?? '');
    });
    return list;
  }, [employees, userByEmpId, query, statusFilter, sortBy]);

  const toggleExpand = async (emp: EmployeeRecordDto) => {
    if (expandedId === emp.id) {
      setExpandedId(null);
      return;
    }
    setExpandedId(emp.id);
    setDraftName(emp.displayName);
    setDraftEmail(emp.email ?? '');
    setDraftPhone(emp.phone ?? '');
    setDraftActive(emp.isActive);
    setError(null);
    if (!empCustomers[emp.id]) {
      setLoadingCustId(emp.id);
      try {
        const res = await api.ops.listEmployeeCustomers(emp.id);
        setEmpCustomers((prev) => ({ ...prev, [emp.id]: res.customers }));
      } catch {
        // Ignore history fetch errors
      } finally {
        setLoadingCustId(null);
      }
    }
  };

  const handleSave = async (empId: string) => {
    if (!draftName.trim()) return;
    setSaving(true);
    setError(null);
    try {
      await api.ops.updateEmployeeRecord(empId, {
        displayName: draftName.trim(),
        email: draftEmail.trim() || null,
        phone: draftPhone.trim() || null,
        isActive: draftActive,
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
        {t(locale, 'nav.employees')} ({filtered.length}/{employees.length})
      </Text>
      <TextInput
        value={query}
        onChangeText={setQuery}
        placeholder={t(locale, 'employee.searchPlaceholder')}
        placeholderTextColor={colors.text.muted}
        style={[styles.input, { minHeight: tokens.minTouchTarget }]}
      />
      <View style={styles.chipRow}>
        {(['active', 'all', 'inactive'] as const).map((s) => (
          <Pressable key={s} onPress={() => setStatusFilter(s)} style={[styles.chip, statusFilter === s && styles.chipActive]}>
            <Text style={[styles.chipText, statusFilter === s && styles.chipTextActive]}>
              {t(locale, s === 'active' ? 'employee.statusActiveOnly' : s === 'all' ? 'employee.statusAll' : 'employee.statusInactiveOnly')}
            </Text>
          </Pressable>
        ))}
        {(['lastJob', 'name', 'hours'] as const).map((k) => (
          <Pressable key={k} onPress={() => setSortBy(k)} style={[styles.chip, sortBy === k && styles.chipActive]}>
            <Text style={[styles.chipText, sortBy === k && styles.chipTextActive]}>
              {t(locale, k === 'lastJob' ? 'employee.sortLastJob' : k === 'name' ? 'employee.sortName' : 'employee.sortHours')}
            </Text>
          </Pressable>
        ))}
      </View>

      {filtered.length === 0 ? (
        <Text style={styles.muted}>{t(locale, 'common.empty')}</Text>
      ) : (
        filtered.map((emp) => {
          const isOpen = expandedId === emp.id;
          const acct = userByEmpId.get(emp.id);
          const history = empCustomers[emp.id] ?? [];
          return (
            <View key={emp.id} style={styles.row}>
              <Pressable onPress={() => void toggleExpand(emp)} style={styles.rowHeader}>
                <View style={styles.rowInfo}>
                  <Text style={styles.rowName}>{emp.displayName}</Text>
                  <Text style={styles.muted}>
                    {t(locale, emp.isActive ? 'status.active' : 'status.inactive')} ·{' '}
                    {t(locale, 'employee.hoursPerMonthBadge', { hours: (emp.hoursPerMonth ?? 0).toFixed(1) })} ·{' '}
                    {t(locale, 'employee.lastBadge', { date: emp.lastJobDate ? emp.lastJobDate.slice(0, 10) : '—' })}
                  </Text>
                  <Text style={styles.accountText}>
                    {t(locale, 'employee.colAccount')}: {acct ? acct.username : t(locale, 'users.notConnected')}
                  </Text>
                </View>
                <Text style={styles.chevron}>{isOpen ? '▾' : '▸'}</Text>
              </Pressable>

              {isOpen ? (
                <View style={styles.editor}>
                  {error ? <Text style={styles.errorText}>{error}</Text> : null}
                  <TextInput style={styles.input} placeholder={t(locale, 'employee.displayName')} placeholderTextColor={colors.text.muted} value={draftName} onChangeText={setDraftName} />
                  <TextInput style={styles.input} placeholder={t(locale, 'employee.email')} placeholderTextColor={colors.text.muted} autoCapitalize="none" value={draftEmail} onChangeText={setDraftEmail} />
                  <TextInput style={styles.input} placeholder={t(locale, 'employee.phone')} placeholderTextColor={colors.text.muted} value={draftPhone} onChangeText={setDraftPhone} />
                  <Pressable onPress={() => setDraftActive((v) => !v)} style={[styles.chip, draftActive && styles.chipActive]}>
                    <Text style={[styles.chipText, draftActive && styles.chipTextActive]}>
                      {t(locale, draftActive ? 'status.active' : 'status.inactive')}
                    </Text>
                  </Pressable>
                  <Pressable onPress={() => void handleSave(emp.id)} disabled={saving} style={[styles.saveBtn, { minHeight: tokens.minTouchTarget }]}>
                    <Text style={styles.saveText}>{saving ? t(locale, 'common.loading') : t(locale, 'common.save')}</Text>
                  </Pressable>

                  <Text style={styles.subLabel}>{t(locale, 'employee.customersWorkedFor')}</Text>
                  {loadingCustId === emp.id ? (
                    <ActivityIndicator color={colors.accent.primary} />
                  ) : history.length === 0 ? (
                    <Text style={styles.muted}>{t(locale, 'employee.noMatchingCustomers')}</Text>
                  ) : (
                    history.slice(0, 10).map((hc) => (
                      <Text key={hc.customerId} style={styles.historyLine}>
                        {hc.customerName} · {hc.visitCount} visits · {hc.hoursLast30d.toFixed(1)}h (30d)
                      </Text>
                    ))
                  )}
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
  subLabel: { fontSize: typography.scale.xs.fontSize, fontWeight: typography.fontWeights.semibold, color: colors.text.secondary, marginTop: spacing[1] },
  muted: { fontSize: typography.scale.xs.fontSize, color: colors.text.muted },
  accountText: { fontSize: typography.scale.xs.fontSize, color: colors.text.secondary },
  errorText: { fontSize: typography.scale.xs.fontSize, color: colors.status.danger.fg },
  input: { borderWidth: 1, borderColor: colors.border.default, borderRadius: radii.md, paddingHorizontal: spacing[3], paddingVertical: spacing[1], color: colors.text.primary, backgroundColor: colors.surface.surface, fontSize: typography.scale.sm.fontSize },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing[1] },
  chip: { borderWidth: 1, borderColor: colors.border.default, backgroundColor: colors.surface.surfaceSubtle, borderRadius: radii.full, paddingHorizontal: spacing[2], paddingVertical: 4, alignSelf: 'flex-start' },
  chipActive: { borderColor: colors.accent.primary, backgroundColor: colors.accent.primarySoft },
  chipText: { fontSize: typography.scale.xs.fontSize, color: colors.text.secondary },
  chipTextActive: { color: colors.accent.primary, fontWeight: typography.fontWeights.semibold },
  row: { borderTopWidth: 1, borderTopColor: colors.border.subtle, paddingTop: spacing[2], gap: spacing[2] },
  rowHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing[2] },
  rowInfo: { flex: 1, gap: 2 },
  rowName: { fontSize: typography.scale.sm.fontSize, fontWeight: typography.fontWeights.semibold, color: colors.text.primary },
  chevron: { color: colors.text.muted, fontSize: typography.scale.md.fontSize },
  editor: { backgroundColor: colors.surface.surfaceSubtle, borderRadius: radii.md, padding: spacing[3], gap: spacing[2] },
  saveBtn: { backgroundColor: colors.accent.primary, borderRadius: radii.md, justifyContent: 'center', alignItems: 'center' },
  saveText: { color: colors.text.inverse, fontWeight: typography.fontWeights.bold, fontSize: typography.scale.sm.fontSize },
  historyLine: { fontSize: typography.scale.xs.fontSize, color: colors.text.primary },
});
