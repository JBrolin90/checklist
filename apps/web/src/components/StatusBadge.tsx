import type { CustomerStatus, JobStatus, TranslationKey, UserRole } from '@checklist/shared';
import {
  getCustomerStatusBadge,
  getJobStatusBadge,
  getRoleBadge,
  statusColors,
  type StatusBadgeToken,
} from '@checklist/ui-design';
import { useLocale } from '../context/LocaleContext.js';

function BadgePill({ token, label }: { token: StatusBadgeToken; label: string }) {
  return (
    <span
      className="cl-badge"
      style={{
        color: token.fg,
        backgroundColor: token.bg,
        borderColor: token.border,
      }}
    >
      {label}
    </span>
  );
}

export function JobStatusBadge({ status }: { status: JobStatus }) {
  const { t } = useLocale();
  const token = getJobStatusBadge(status);
  const key = `status.${status}` as TranslationKey;
  return <BadgePill token={token} label={t(key)} />;
}

export function CustomerStatusBadge({ status }: { status: CustomerStatus }) {
  const { t } = useLocale();
  const token = getCustomerStatusBadge(status);
  const key = `status.${status}` as TranslationKey;
  return <BadgePill token={token} label={t(key)} />;
}

export function RoleBadge({ role }: { role: UserRole }) {
  const { t } = useLocale();
  const token = getRoleBadge(role);
  const key = `role.${role}` as TranslationKey;
  return <BadgePill token={token} label={t(key)} />;
}

export function OverdueBadge() {
  const { t } = useLocale();
  const token: StatusBadgeToken = {
    key: 'overdue',
    semantic: 'warning',
    labelKey: 'jobs.overdue',
    fallbackLabel: 'Overdue',
    ...statusColors.warning,
  };
  return <BadgePill token={token} label={t('jobs.overdue')} />;
}
