import { describe, expect, it } from 'vitest';
import {
  inviteUserRequestSchema,
  normalizeUserRoles,
  resolvePrimaryRole,
  updateUserRolesRequestSchema,
  userHasRole,
} from './index.js';

describe('multi-role helpers & schemas', () => {
  it('orders and deduplicates roles according to ROLE_PRIORITY', () => {
    const res = normalizeUserRoles('employee', ['customer', 'ops_lead', 'employee']);
    expect(res.role).toBe('ops_lead');
    expect(res.roles).toEqual(['ops_lead', 'employee', 'customer']);
    expect(resolvePrimaryRole(['customer', 'sys_admin'])).toBe('sys_admin');
  });

  it('throws when no role is supplied', () => {
    expect(() => normalizeUserRoles(undefined, [])).toThrow(/At least one role/);
  });

  it('checks membership across multi-role users via userHasRole', () => {
    const u = { role: 'ops_lead' as const, roles: ['ops_lead' as const, 'employee' as const] };
    expect(userHasRole(u, 'employee')).toBe(true);
    expect(userHasRole(u, 'sys_admin')).toBe(false);
    expect(userHasRole(u, 'customer', 'ops_lead')).toBe(true);
  });

  it('validates multi-role invite requests and customerId requirement', () => {
    const ok = inviteUserRequestSchema.safeParse({
      username: 'multi.user',
      displayName: 'Multi User',
      roles: ['ops_lead', 'employee'],
    });
    expect(ok.success).toBe(true);

    const missingCust = inviteUserRequestSchema.safeParse({
      username: 'cust.emp',
      displayName: 'Cust Emp',
      roles: ['employee', 'customer'],
    });
    expect(missingCust.success).toBe(false);

    const emptyRoles = inviteUserRequestSchema.safeParse({
      username: 'no.roles',
      displayName: 'No Roles',
    });
    expect(emptyRoles.success).toBe(false);
  });

  it('validates updateUserRolesRequestSchema', () => {
    expect(
      updateUserRolesRequestSchema.safeParse({ roles: ['employee', 'ops_lead'] }).success,
    ).toBe(true);
    expect(
      updateUserRolesRequestSchema.safeParse({ roles: ['customer'], customerId: null }).success,
    ).toBe(false);
  });
});
