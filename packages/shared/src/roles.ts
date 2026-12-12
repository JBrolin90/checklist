import type { UserRole } from './types.js';

export const ROLE_PRIORITY: readonly UserRole[] = [
  'sys_admin',
  'ops_lead',
  'employee',
  'customer',
];

export function resolvePrimaryRole(roles: readonly UserRole[]): UserRole {
  for (const candidate of ROLE_PRIORITY) {
    if (roles.includes(candidate)) {
      return candidate;
    }
  }
  throw new Error('At least one valid role is required');
}

export function normalizeUserRoles(
  role?: UserRole,
  roles?: readonly UserRole[],
): { role: UserRole; roles: UserRole[] } {
  const collected = new Set<UserRole>();
  if (roles) {
    for (const r of roles) collected.add(r);
  }
  if (role) {
    collected.add(role);
  }
  const ordered = ROLE_PRIORITY.filter((r) => collected.has(r));
  if (ordered.length === 0) {
    throw new Error('At least one role must be specified');
  }
  return {
    role: ordered[0]!,
    roles: ordered,
  };
}

export function userHasRole(
  user: { role: UserRole; roles?: readonly UserRole[] },
  ...allowed: UserRole[]
): boolean {
  const effective = user.roles && user.roles.length > 0 ? user.roles : [user.role];
  return allowed.some((target) => effective.includes(target));
}
