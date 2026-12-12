import type { SupportedLocale, UserRole } from '@checklist/shared';

export interface AuthSessionUser {
  id: string;
  tenantId: string;
  username: string;
  displayName: string;
  role: UserRole;
  roles: UserRole[];
  customerId: string | null;
  preferredLanguage: SupportedLocale | null;
  isActive: boolean;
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
