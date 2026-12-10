import {
  roleColors,
  statusColors,
  type RoleAccentKey,
  type SemanticStatusKey,
  type TonePalette,
} from './tokens/colors.js';

export type JobStatus =
  | 'scheduled'
  | 'in_progress'
  | 'awaiting_signoff'
  | 'completed'
  | 'cancelled';

export type CustomerStatus = 'active' | 'inactivity_warned' | 'inactive' | 'purged';

export type UserRole = RoleAccentKey;

export interface StatusBadgeToken extends TonePalette {
  readonly key: string;
  readonly semantic: SemanticStatusKey | RoleAccentKey;
  readonly labelKey: string;
  readonly fallbackLabel: string;
}

const JOB_STATUS_BADGES: Readonly<Record<JobStatus, StatusBadgeToken>> = {
  scheduled: {
    key: 'scheduled',
    semantic: 'pending',
    labelKey: 'status.job.scheduled',
    fallbackLabel: 'Scheduled',
    ...statusColors.pending,
  },
  in_progress: {
    key: 'in_progress',
    semantic: 'in_progress',
    labelKey: 'status.job.in_progress',
    fallbackLabel: 'In Progress',
    ...statusColors.in_progress,
  },
  awaiting_signoff: {
    key: 'awaiting_signoff',
    semantic: 'awaiting_signoff',
    labelKey: 'status.job.awaiting_signoff',
    fallbackLabel: 'Awaiting Sign-Off',
    ...statusColors.awaiting_signoff,
  },
  completed: {
    key: 'completed',
    semantic: 'completed',
    labelKey: 'status.job.completed',
    fallbackLabel: 'Completed',
    ...statusColors.completed,
  },
  cancelled: {
    key: 'cancelled',
    semantic: 'cancelled',
    labelKey: 'status.job.cancelled',
    fallbackLabel: 'Cancelled',
    ...statusColors.cancelled,
  },
};

const CUSTOMER_STATUS_BADGES: Readonly<Record<CustomerStatus, StatusBadgeToken>> = {
  active: {
    key: 'active',
    semantic: 'completed',
    labelKey: 'status.customer.active',
    fallbackLabel: 'Active',
    ...statusColors.completed,
  },
  inactivity_warned: {
    key: 'inactivity_warned',
    semantic: 'warning',
    labelKey: 'status.customer.inactivity_warned',
    fallbackLabel: 'Inactivity Warning',
    ...statusColors.warning,
  },
  inactive: {
    key: 'inactive',
    semantic: 'cancelled',
    labelKey: 'status.customer.inactive',
    fallbackLabel: 'Inactive',
    ...statusColors.cancelled,
  },
  purged: {
    key: 'purged',
    semantic: 'danger',
    labelKey: 'status.customer.purged',
    fallbackLabel: 'Purged',
    ...statusColors.danger,
  },
};

const ROLE_BADGES: Readonly<Record<UserRole, StatusBadgeToken>> = {
  employee: {
    key: 'employee',
    semantic: 'employee',
    labelKey: 'role.employee',
    fallbackLabel: 'Employee',
    ...roleColors.employee,
  },
  customer: {
    key: 'customer',
    semantic: 'customer',
    labelKey: 'role.customer',
    fallbackLabel: 'Customer',
    ...roleColors.customer,
  },
  ops_lead: {
    key: 'ops_lead',
    semantic: 'ops_lead',
    labelKey: 'role.ops_lead',
    fallbackLabel: 'Operation Lead',
    ...roleColors.ops_lead,
  },
  sys_admin: {
    key: 'sys_admin',
    semantic: 'sys_admin',
    labelKey: 'role.sys_admin',
    fallbackLabel: 'Sys Admin',
    ...roleColors.sys_admin,
  },
};

export function getJobStatusBadge(status: JobStatus): StatusBadgeToken {
  return JOB_STATUS_BADGES[status];
}

export function getCustomerStatusBadge(status: CustomerStatus): StatusBadgeToken {
  return CUSTOMER_STATUS_BADGES[status];
}

export function getRoleBadge(role: UserRole): StatusBadgeToken {
  return ROLE_BADGES[role];
}
