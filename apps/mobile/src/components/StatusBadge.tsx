import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import {
  t,
  type CustomerType,
  type JobStatus,
  type SupportedLocale,
  type TranslationKey,
  type UserRole,
} from '@checklist/shared';
import {
  getJobStatusBadge,
  getRoleBadge,
  radii,
  spacing,
  statusColors,
  typography,
} from '@checklist/ui-design';

const JOB_LABEL_KEYS: Record<JobStatus, TranslationKey> = {
  scheduled: 'status.scheduled',
  in_progress: 'status.in_progress',
  awaiting_signoff: 'status.awaiting_signoff',
  completed: 'status.completed',
  cancelled: 'status.cancelled',
};

const ROLE_LABEL_KEYS: Record<UserRole, TranslationKey> = {
  employee: 'role.employee',
  customer: 'role.customer',
  ops_lead: 'role.ops_lead',
  sys_admin: 'role.sys_admin',
};

export function JobStatusBadge({ status, locale }: { status: JobStatus; locale: SupportedLocale }) {
  const badge = getJobStatusBadge(status);
  return (
    <View style={[styles.pill, { backgroundColor: badge.bg, borderColor: badge.border }]}>
      <Text style={[styles.label, { color: badge.fg }]}>{t(locale, JOB_LABEL_KEYS[status])}</Text>
    </View>
  );
}

export function RoleBadge({ role, locale }: { role: UserRole; locale: SupportedLocale }) {
  const badge = getRoleBadge(role);
  return (
    <View style={[styles.pill, { backgroundColor: badge.bg, borderColor: badge.border }]}>
      <Text style={[styles.label, { color: badge.fg }]}>{t(locale, ROLE_LABEL_KEYS[role])}</Text>
    </View>
  );
}

export function OverdueBadge({ locale }: { locale: SupportedLocale }) {
  return (
    <View
      style={[
        styles.pill,
        { backgroundColor: statusColors.warning.bg, borderColor: statusColors.warning.border },
      ]}
    >
      <Text style={[styles.label, { color: statusColors.warning.fg }]}>
        {t(locale, 'jobs.overdue')}
      </Text>
    </View>
  );
}

export function CustomerTypeBadge({
  customerType,
  isRutEligible,
  locale,
}: {
  customerType?: CustomerType | null;
  isRutEligible?: boolean | null;
  locale: SupportedLocale;
}) {
  if (!customerType && isRutEligible == null) return null;
  const typeLabel =
    customerType === 'company'
      ? t(locale, 'opsLead.customerCompany')
      : customerType === 'private'
        ? t(locale, 'opsLead.customerPrivate')
        : null;
  const typeTone = customerType === 'company' ? statusColors.warning : statusColors.pending;
  const showRut = isRutEligible === true || (customerType === 'private' && isRutEligible !== false);
  const rutTone = showRut ? statusColors.completed : statusColors.cancelled;

  return (
    <View style={styles.row}>
      {typeLabel ? (
        <View style={[styles.pill, { backgroundColor: typeTone.bg, borderColor: typeTone.border }]}>
          <Text style={[styles.label, { color: typeTone.fg }]}>{typeLabel}</Text>
        </View>
      ) : null}
      <View style={[styles.pill, { backgroundColor: rutTone.bg, borderColor: rutTone.border }]}>
        <Text style={[styles.label, { color: rutTone.fg }]}>
          {showRut ? `${t(locale, 'customer.colRut')} ✓` : `— ${t(locale, 'customer.colRut')}`}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing[1],
  },
  pill: {
    borderWidth: 1,
    borderRadius: radii.full,
    paddingHorizontal: spacing[2],
    paddingVertical: 3,
    alignSelf: 'flex-start',
  },
  label: {
    fontSize: typography.scale.xs.fontSize,
    fontWeight: typography.fontWeights.semibold,
  },
});
