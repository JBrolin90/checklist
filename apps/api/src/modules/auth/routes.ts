import { eq } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { users } from '@checklist/db';
import {
  activateAccountRequestSchema,
  inviteUserRequestSchema,
  loginRequestSchema,
  logoutRequestSchema,
  normalizeUserRoles,
  refreshTokenRequestSchema,
  type SupportedLocale,
} from '@checklist/shared';
import { generateOralOtp, hashOtp, verifyOtp } from '@checklist/shared/otp';
import type { ApiContext } from '../../types.js';
import { badRequest, conflict, forbidden, notFound, parseOrThrow, unauthorized } from '../../http-errors.js';
import { hashPassword, verifyPassword } from './password.js';
import { ACCESS_TOKEN_TTL_SECONDS } from './tokens.js';
import { getAuthUser, hasRole, requireRole } from './guard.js';

const OTP_TTL_MS = 48 * 60 * 60 * 1000;

function toLocale(value: string | null): SupportedLocale | null {
  return value === 'en' || value === 'sv' || value === 'es' ? value : null;
}

function serializeUserSummary(user: typeof users.$inferSelect) {
  return {
    id: user.id,
    tenantId: user.tenantId,
    username: user.username,
    displayName: user.displayName,
    givenName: user.givenName,
    familyName: user.familyName,
    role: user.role,
    roles: user.roles && user.roles.length > 0 ? user.roles : [user.role],
    customerId: user.customerId,
    employeeId: user.employeeId ?? null,
    email: user.email ?? null,
    phone: user.phone ?? null,
    preferredLanguage: toLocale(user.preferredLanguage),
    isActive: user.isActive,
    activatedAt: user.activatedAt?.toISOString() ?? null,
    createdAt: user.createdAt.toISOString(),
  };
}

async function resolveUserForPublicAuth(
  ctx: ApiContext,
  username: string,
  tenantSlug?: string,
): Promise<typeof users.$inferSelect | null> {
  if (tenantSlug) {
    const tenant = await ctx.repos.auth.findTenantBySlug(tenantSlug);
    if (!tenant) return null;
    return ctx.repos.auth.findUserByUsername(tenant.id, username);
  }

  const matched = await ctx.db
    .select()
    .from(users)
    .where(eq(users.username, username))
    .limit(2);

  if (matched.length === 0) return null;
  if (matched.length > 1) {
    throw badRequest('Multiple tenants match username; provide x-tenant-slug header');
  }
  return matched[0] ?? null;
}

async function issueAuthTokens(
  ctx: ApiContext,
  user: typeof users.$inferSelect,
  userAgent?: string,
) {
  const accessToken = ctx.tokens.signAccessToken({
    userId: user.id,
    tenantId: user.tenantId,
    role: user.role,
    roles: user.roles && user.roles.length > 0 ? user.roles : [user.role],
    username: user.username,
    customerId: user.customerId,
  });
  const refresh = ctx.tokens.generateRefreshToken();
  await ctx.repos.auth.createSession(user.tenantId, {
    userId: user.id,
    refreshTokenHash: refresh.hash,
    expiresAt: refresh.expiresAt,
    userAgent: userAgent ?? null,
  });

  return {
    accessToken,
    refreshToken: refresh.token,
    expiresInSeconds: ACCESS_TOKEN_TTL_SECONDS,
    user: serializeUserSummary(user),
  };
}

export async function registerAuthRoutes(app: FastifyInstance, ctx: ApiContext): Promise<void> {
  app.post(
    '/api/v1/auth/invite',
    { preHandler: requireRole('ops_lead', 'sys_admin') },
    async (request, reply) => {
      const actor = getAuthUser(request);
      const body = parseOrThrow(inviteUserRequestSchema, request.body);
      const { role, roles } = normalizeUserRoles(body.role, body.roles);

      if (roles.includes('sys_admin') && !hasRole(actor, 'sys_admin')) {
        throw forbidden('Only sys_admin may assign the sys_admin role');
      }

      if (body.customerId) {
        const customer = await ctx.repos.master.findCustomerById(actor.tenantId, body.customerId);
        if (!customer) throw notFound('Customer not found');
      }

      if (body.employeeId) {
        const employee = await ctx.repos.library.findEmployeeRecordById(actor.tenantId, body.employeeId);
        if (!employee) throw notFound('Employee record not found');
        const existingOwner = await ctx.repos.auth.findUserByEmployeeId(actor.tenantId, body.employeeId);
        if (existingOwner && existingOwner.username !== body.username) {
          throw conflict(
            `This employee already has a linked user account (${existingOwner.username}). Only one account per employee is allowed.`,
          );
        }
      }

      let user = await ctx.repos.auth.findUserByUsername(actor.tenantId, body.username);
      if (!user) {
        user = await ctx.repos.auth.createUser(actor.tenantId, {
          username: body.username,
          displayName: body.displayName,
          givenName: body.givenName ?? null,
          familyName: body.familyName ?? null,
          role,
          roles,
          customerId: body.customerId ?? null,
          employeeId: body.employeeId ?? null,
          preferredLanguage: body.preferredLanguage ?? null,
          email: body.email ?? null,
          phone: body.phone ?? null,
        });
      } else {
        if (user.roles.includes('sys_admin') && !hasRole(actor, 'sys_admin')) {
          throw forbidden('Only sys_admin may modify a sys_admin user');
        }
        const existingRoles = user.roles.length > 0 ? user.roles : [user.role];
        const merged = normalizeUserRoles(undefined, [...existingRoles, ...roles]);
        const updated = await ctx.repos.auth.updateUserRoles(actor.tenantId, user.id, {
          role: merged.role,
          roles: merged.roles,
          ...(body.customerId !== undefined ? { customerId: body.customerId } : {}),
          ...(body.employeeId !== undefined ? { employeeId: body.employeeId } : {}),
        });
        if (updated) user = updated;
      }

      const otp = generateOralOtp();
      const expiresAt = new Date(ctx.clock.now().getTime() + OTP_TTL_MS);
      await ctx.repos.auth.createActivationOtp(actor.tenantId, {
        userId: user.id,
        otpHash: hashOtp(otp),
        expiresAt,
        createdByUserId: actor.userId,
      });

      return reply.status(201).send({
        userId: user.id,
        username: user.username,
        otp,
        expiresAt: expiresAt.toISOString(),
      });
    },
  );

  app.post('/api/v1/auth/activate', async (request, reply) => {
    const body = parseOrThrow(activateAccountRequestSchema, request.body);
    const tenantSlug =
      typeof request.headers['x-tenant-slug'] === 'string'
        ? request.headers['x-tenant-slug']
        : undefined;

    const user = await resolveUserForPublicAuth(ctx, body.username, tenantSlug);
    if (!user) throw unauthorized('Invalid username or OTP');

    const now = ctx.clock.now();
    const activeOtp = await ctx.repos.auth.findActiveOtp(user.tenantId, user.id, now);
    if (!activeOtp || !verifyOtp(body.otp, activeOtp.otpHash)) {
      throw unauthorized('Invalid or expired OTP');
    }

    const passwordHash = await hashPassword(body.newPassword);
    await ctx.repos.auth.markOtpUsed(user.tenantId, activeOtp.id, now);
    let updated = await ctx.repos.auth.activateUserPassword(user.tenantId, user.id, passwordHash);
    if (updated && body.preferredLanguage !== undefined) {
      updated = await ctx.repos.auth.updatePreferredLanguage(
        user.tenantId,
        user.id,
        body.preferredLanguage,
      );
    }
    if (!updated) throw unauthorized('Account activation failed');

    const tokens = await issueAuthTokens(ctx, updated, request.headers['user-agent']);
    return reply.status(200).send(tokens);
  });

  app.post('/api/v1/auth/login', async (request, reply) => {
    const body = parseOrThrow(loginRequestSchema, request.body);
    const tenantSlug =
      typeof request.headers['x-tenant-slug'] === 'string'
        ? request.headers['x-tenant-slug']
        : undefined;

    const user = await resolveUserForPublicAuth(ctx, body.username, tenantSlug);
    if (!user || !user.isActive || !user.passwordHash) {
      throw unauthorized('Invalid username or password');
    }

    const valid = await verifyPassword(body.password, user.passwordHash);
    if (!valid) {
      throw unauthorized('Invalid username or password');
    }

    const tokens = await issueAuthTokens(ctx, user, request.headers['user-agent']);
    return reply.status(200).send(tokens);
  });

  app.post('/api/v1/auth/refresh', async (request, reply) => {
    const body = parseOrThrow(refreshTokenRequestSchema, request.body);
    const tokenHash = ctx.tokens.hashRefreshToken(body.refreshToken);
    const session = await ctx.repos.auth.findActiveSessionByHash(tokenHash, ctx.clock.now());
    if (!session) {
      throw unauthorized('Invalid or expired refresh token');
    }

    const user = await ctx.repos.auth.findUserById(session.tenantId, session.userId);
    if (!user || !user.isActive) {
      throw unauthorized('User account is inactive');
    }

    await ctx.repos.auth.revokeSession(session.tenantId, session.id);
    const tokens = await issueAuthTokens(ctx, user, request.headers['user-agent']);
    return reply.status(200).send(tokens);
  });

  app.post('/api/v1/auth/logout', async (request, reply) => {
    const actor = getAuthUser(request);
    const body = parseOrThrow(logoutRequestSchema, request.body ?? {});
    if (body.refreshToken) {
      const tokenHash = ctx.tokens.hashRefreshToken(body.refreshToken);
      const session = await ctx.repos.auth.findActiveSessionByHash(tokenHash, ctx.clock.now());
      if (session && session.tenantId === actor.tenantId && session.userId === actor.userId) {
        await ctx.repos.auth.revokeSession(actor.tenantId, session.id);
      }
    } else {
      await ctx.repos.auth.revokeAllUserSessions(actor.tenantId, actor.userId);
    }
    return reply.status(204).send();
  });

  app.get('/api/v1/auth/me', async (request) => {
    const actor = getAuthUser(request);
    const user = await ctx.repos.auth.findUserById(actor.tenantId, actor.userId);
    if (!user) throw unauthorized('User not found');
    const emp = user.employeeId
      ? await ctx.repos.library.findEmployeeRecordById(actor.tenantId, user.employeeId)
      : null;
    return {
      user: serializeUserSummary(user),
      employeeRecord: emp
        ? {
            id: emp.id,
            displayName: emp.displayName,
            givenName: emp.givenName,
            familyName: emp.familyName,
            email: emp.email,
            phone: emp.phone,
            isActive: emp.isActive,
            lastJobDate: emp.lastJobDate?.toISOString() ?? null,
            hoursPerMonth: Number(emp.hoursPerMonth ?? 0),
          }
        : null,
    };
  });

  app.post('/api/v1/auth/sse-ticket', async (request) => {
    const actor = getAuthUser(request);
    return ctx.tokens.issueSseTicket(actor.tenantId, actor.userId);
  });
}
