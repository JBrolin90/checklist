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
  customerId: string | null;
  type: string;
  message: string;
  isRead: boolean;
  createdAt: string;
}

export interface InviteUserResult {
  userId: string;
  username: string;
  otp: string;
  expiresAt: string;
}

export type RoleScreenTarget = 'employee' | 'customer' | 'ops_lead';

/**
 * Maps an authenticated user's role to the primary mobile role-adaptive workspace.
 * Sys Admins use the Ops Lead mobile surface when signing in on a handheld device.
 */
export function resolveRoleScreen(role: UserRole): RoleScreenTarget {
  if (role === 'employee') return 'employee';
  if (role === 'customer') return 'customer';
  return 'ops_lead';
}

/**
 * Returns the distinct ordered mobile workspaces available to a multi-role user.
 */
export function resolveAvailableScreens(roles: readonly UserRole[]): RoleScreenTarget[] {
  const seen = new Set<RoleScreenTarget>();
  for (const role of roles) {
    seen.add(resolveRoleScreen(role));
  }
  const order: RoleScreenTarget[] = ['ops_lead', 'employee', 'customer'];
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
