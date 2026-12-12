import { describe, expect, it } from 'vitest';
import { hashPassword, verifyPassword } from './modules/auth/password.js';
import { ACCESS_TOKEN_TTL_SECONDS, SSE_TICKET_TTL_SECONDS, TokenService } from './modules/auth/tokens.js';
import { assertJobAccess, type JobAccessCheckDeps } from './modules/auth/guard.js';
import { HttpError } from './http-errors.js';
import type { AuthUser, Clock } from './types.js';

function createFakeClock(initialIso = '2026-06-01T08:00:00.000Z'): Clock & { advanceMs(ms: number): void } {
  let nowMs = new Date(initialIso).getTime();
  return {
    now: () => new Date(nowMs),
    advanceMs(ms: number) {
      nowMs += ms;
    },
  };
}

describe('auth password hashing', () => {
  it('hashes with unique salts and verifies matching passwords', async () => {
    const hash1 = await hashPassword('CorrectHorseBatteryStaple!');
    const hash2 = await hashPassword('CorrectHorseBatteryStaple!');

    expect(hash1).not.toBe(hash2);
    expect(hash1.startsWith('scrypt$')).toBe(true);
    expect(await verifyPassword('CorrectHorseBatteryStaple!', hash1)).toBe(true);
    expect(await verifyPassword('wrong-password', hash1)).toBe(false);
    expect(await verifyPassword('anything', 'invalid-format')).toBe(false);
  });
});

describe('TokenService (JWT, refresh, single-use SSE ticket)', () => {
  it('signs and verifies access tokens and rejects tampered or expired tokens', () => {
    const clock = createFakeClock();
    const tokens = new TokenService('jwt-secret-test-key', 'refresh-secret-test-key', clock);

    const jwt = tokens.signAccessToken({
      userId: 'user-1',
      tenantId: 'tenant-1',
      role: 'employee',
      username: 'anna',
      customerId: null,
    });

    const verified = tokens.verifyAccessToken(jwt);
    expect(verified?.sub).toBe('user-1');
    expect(verified?.tenantId).toBe('tenant-1');
    expect(verified?.role).toBe('employee');

    const tampered = `${jwt.slice(0, -4)}XXXX`;
    expect(tokens.verifyAccessToken(tampered)).toBeNull();

    clock.advanceMs((ACCESS_TOKEN_TTL_SECONDS + 1) * 1000);
    expect(tokens.verifyAccessToken(jwt)).toBeNull();
  });

  it('generates opaque refresh tokens with deterministic HMAC hashes', () => {
    const clock = createFakeClock();
    const tokens = new TokenService('jwt-secret', 'refresh-secret', clock);
    const pair = tokens.generateRefreshToken();

    expect(pair.token.length).toBeGreaterThanOrEqual(32);
    expect(tokens.hashRefreshToken(pair.token)).toBe(pair.hash);
    expect(pair.expiresAt.getTime()).toBeGreaterThan(clock.now().getTime());
  });

  it('enforces single-use and 60s expiry on SSE tickets', () => {
    const clock = createFakeClock();
    const tokens = new TokenService('jwt-secret', 'refresh-secret', clock);

    const { ticket } = tokens.issueSseTicket('tenant-1', 'user-1');
    expect(tokens.consumeSseTicket(ticket)).toEqual({ tenantId: 'tenant-1', userId: 'user-1' });
    // Single-use: second consume must fail
    expect(tokens.consumeSseTicket(ticket)).toBeNull();

    const { ticket: expiring } = tokens.issueSseTicket('tenant-1', 'user-2');
    clock.advanceMs((SSE_TICKET_TTL_SECONDS + 1) * 1000);
    expect(tokens.consumeSseTicket(expiring)).toBeNull();
  });
});

describe('assertJobAccess RBAC & ownership guard', () => {
  const deps: JobAccessCheckDeps = {
    async findJobById(tenantId, jobId) {
      if (tenantId === 't1' && jobId === 'job-1') {
        return { id: 'job-1', tenantId: 't1', siteId: 'site-1' };
      }
      return null;
    },
    async findSiteById(tenantId, siteId) {
      if (tenantId === 't1' && siteId === 'site-1') {
        return { id: 'site-1', customerId: 'cust-1' };
      }
      return null;
    },
    async isEmployeeAssigned(tenantId, jobId, employeeUserId) {
      return tenantId === 't1' && jobId === 'job-1' && employeeUserId === 'emp-assigned';
    },
  };

  function makeUser(overrides: Partial<AuthUser>): AuthUser {
    const role = overrides.role ?? 'employee';
    return {
      userId: 'u1',
      tenantId: 't1',
      username: 'user',
      displayName: 'User',
      role,
      roles: overrides.roles ?? [role],
      customerId: null,
      preferredLanguage: 'en',
      ...overrides,
    };
  }

  it('allows ops_lead and sys_admin within tenant, denies cross-tenant', async () => {
    const ol = await assertJobAccess(deps, makeUser({ role: 'ops_lead' }), 'job-1');
    expect(ol.customerId).toBe('cust-1');

    const admin = await assertJobAccess(deps, makeUser({ role: 'sys_admin' }), 'job-1');
    expect(admin.siteId).toBe('site-1');

    await expect(
      assertJobAccess(deps, makeUser({ tenantId: 't2', role: 'ops_lead' }), 'job-1'),
    ).rejects.toMatchObject({ statusCode: 404 });
  });

  it('allows assigned employee and rejects unassigned employee with 403', async () => {
    const ok = await assertJobAccess(
      deps,
      makeUser({ userId: 'emp-assigned', role: 'employee' }),
      'job-1',
    );
    expect(ok.jobId).toBe('job-1');

    await expect(
      assertJobAccess(deps, makeUser({ userId: 'emp-other', role: 'employee' }), 'job-1'),
    ).rejects.toBeInstanceOf(HttpError);
    await expect(
      assertJobAccess(deps, makeUser({ userId: 'emp-other', role: 'employee' }), 'job-1'),
    ).rejects.toMatchObject({ statusCode: 403 });
  });

  it('allows owning customer and rejects other customer with 403', async () => {
    const ok = await assertJobAccess(
      deps,
      makeUser({ role: 'customer', customerId: 'cust-1' }),
      'job-1',
    );
    expect(ok.customerId).toBe('cust-1');

    await expect(
      assertJobAccess(deps, makeUser({ role: 'customer', customerId: 'cust-2' }), 'job-1'),
    ).rejects.toMatchObject({ statusCode: 403 });
  });
});
