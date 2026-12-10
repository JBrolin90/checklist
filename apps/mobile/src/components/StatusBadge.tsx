import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { t, type JobStatus, type SupportedLocale, type TranslationKey, type UserRole } from '@checklist/shared';
import { getJobStatusBadge, getRoleBadge, radii, spacing, typography } from '@checklist/ui-design';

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

const styles = StyleSheet.create({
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
