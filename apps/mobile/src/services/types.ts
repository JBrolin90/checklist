import type { JobDto, SupportedLocale, UserRole } from '@checklist/shared';

export interface AuthSessionUser {
  id: string;
  tenantId: string;
  username: string;
  displayName: string;
  givenName?: string | null;
  familyName?: string | null;
  email?: string | null;
  phone?: string | null;
  role: UserRole;
  roles: UserRole[];
  customerId: string | null;
  employeeId?: string | null;
  preferredLanguage: SupportedLocale | null;
  isActive: boolean;
  activatedAt?: string | null;
}

export interface EmployeeProfileStats {
  id: string;
  displayName: string;
  givenName: string | null;
  familyName: string | null;
  email: string | null;
  phone: string | null;
  isActive: boolean;
  lastJobDate: string | null;
  hoursPerMonth: number;
}

export interface AuthMeResponse {
  user: AuthSessionUser;
  employeeRecord?: EmployeeProfileStats | null;
}

export interface AuthTokensPayload {
  accessToken: string;
  refreshToken: string;
  expiresInSeconds: number;
  user: AuthSessionUser;
}

export interface ApiNotification {
  id: string;
  tenantId: string;
  recipientRole: string;
  kind?: string;
  title?: string;
  body?: string;
  entityType?: string | null;
  entityId?: string | null;
  readAt?: string | null;
  customerId?: string | null;
  type?: string;
  message?: string;
  isRead?: boolean;
  createdAt: string;
}

export interface HealthResponse {
  status: 'ok' | 'ready' | 'not_ready';
  timestamp?: string;
  error?: string;
}

export interface SyncFieldDiffDto {
  field: string;
  from: string | null;
  to: string | null;
}

export interface SyncChangeItemDto {
  externalId: string;
  name: string;
  action: 'create' | 'update';
  fields?: SyncFieldDiffDto[];
}

export interface SyncGroupChangesDto {
  created: SyncChangeItemDto[];
  updated: SyncChangeItemDto[];
  unchangedCount: number;
}

export interface SyncChangesReportDto {
  jobTypes: SyncGroupChangesDto;
  customers: SyncGroupChangesDto;
  sites: SyncGroupChangesDto;
  employees: SyncGroupChangesDto;
}

export interface SyncSummaryDto {
  source?: string;
  dryRun?: boolean;
  latestScheduleDate?: string | null;
  jobTypes?: { total: number; upserted: number };
  customers?: {
    total: number;
    active: number;
    inactive: number;
    upserted: number;
    classifiedPrivate?: number;
    classifiedCompany?: number;
    unclassified?: number;
  };
  sites?: { total: number; upserted: number };
  employees?: {
    total: number;
    active: number;
    inactive: number;
    upserted: number;
    customerLinksUpserted?: number;
  };
  changes?: SyncChangesReportDto;
}

export interface SyncRunDto {
  id: string;
  tenantId: string;
  source: string;
  externalSource?: string;
  dryRun: boolean;
  status: string;
  summary?: SyncSummaryDto | null;
  startedAt: string;
  finishedAt: string | null;
  errorMessage?: string | null;
}

export interface HemsConnectionSettingsDto {
  host: string;
  port: number;
  database: string;
  user: string;
  hasPassword: boolean;
  trustServerCertificate: boolean;
  source: 'db' | 'env' | 'none';
}

export interface AdminOverviewResponse {
  tenantId: string;
  serverTimestamp: string;
  counts: {
    users: number;
    activeUsers: number;
    customers: number;
    connectedCustomers: number;
    employees: number;
    connectedEmployees: number;
    sites: number;
    jobTypes: number;
    templates: number;
  };
  hemsSyncConfigured: boolean;
  recentSyncRuns: SyncRunDto[];
}

export interface RetentionRunSummary {
  dryRun: boolean;
  evaluatedAt: string;
  warnedCustomerIds: string[];
  inactivatedCustomerIds: string[];
  purgedCustomerIds: string[];
  deletedPhotoCount: number;
}

export interface InviteUserResult {
  userId: string;
  username: string;
  otp: string;
  expiresAt: string;
}

export type RoleScreenTarget = 'sys_admin' | 'ops_lead' | 'employee' | 'customer';

/**
 * Maps an authenticated user's role to its dedicated mobile workspace.
 */
export function resolveRoleScreen(role: UserRole): RoleScreenTarget {
  if (role === 'sys_admin') return 'sys_admin';
  if (role === 'ops_lead') return 'ops_lead';
  if (role === 'customer') return 'customer';
  return 'employee';
}

/**
 * Returns the distinct ordered mobile workspaces available to a multi-role user.
 */
export function resolveAvailableScreens(roles: readonly UserRole[]): RoleScreenTarget[] {
  const seen = new Set<RoleScreenTarget>();
  for (const role of roles) {
    seen.add(resolveRoleScreen(role));
  }
  const order: RoleScreenTarget[] = ['sys_admin', 'ops_lead', 'employee', 'customer'];
  return order.filter((target) => seen.has(target));
}

export function localIsoDate(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function localHmTime(now = new Date()): string {
  const h = String(now.getHours()).padStart(2, '0');
  const m = String(now.getMinutes()).padStart(2, '0');
  return `${h}:${m}`;
}

export function isJobOverdue(
  job: Pick<JobDto, 'status' | 'scheduledDate' | 'scheduledStartTime'>,
  now = new Date(),
): boolean {
  if (job.status !== 'scheduled') return false;
  const today = localIsoDate(now);
  if (job.scheduledDate < today) return true;
  if (job.scheduledDate > today) return false;
  return (job.scheduledStartTime ?? '23:59') < localHmTime(now);
}

function transliteratePart(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[åä]/g, 'a')
    .replace(/ö/g, 'o')
    .replace(/[éèêë]/g, 'e')
    .replace(/[áàâã]/g, 'a')
    .replace(/[íìîï]/g, 'i')
    .replace(/[óòôõ]/g, 'o')
    .replace(/[úùûü]/g, 'u')
    .replace(/ñ/g, 'n')
    .replace(/[^a-z0-9._-]+/g, '.')
    .replace(/\.{2,}/g, '.')
    .replace(/^\.+|\.+$/g, '');
}

export function suggestUsername(
  given?: string | null,
  family?: string | null,
  displayName?: string | null,
): string {
  const g = given ? transliteratePart(given) : '';
  const f = family ? transliteratePart(family) : '';
  let candidate = g && f ? `${g}.${f}` : transliteratePart(displayName ?? '');
  if (!candidate) candidate = 'user';
  if (candidate.length < 3) candidate = `${candidate}.01`;
  return candidate.slice(0, 64);
}

export function buildPhotoUrl(
  baseUrl: string,
  photo: { id: string; jobId: string; url?: string },
): string {
  const cleanBase = baseUrl.replace(/\/+$/, '');
  const rel = photo.url ?? `/api/v1/jobs/${photo.jobId}/photos/${photo.id}`;
  if (rel.startsWith('http://') || rel.startsWith('https://')) return rel;
  return `${cleanBase}${rel.startsWith('/') ? rel : `/${rel}`}`;
}
