import { and, desc, eq, gt, isNull, sql } from 'drizzle-orm';
import type { ChecklistDb } from '../client.js';
import {
  tenants,
  userActivationOtps,
  userSessions,
  users,
  type UserRole,
} from '../schema/core.js';
import { createUserAccountRepo } from './user-account-repo.js';

export interface CreateTenantInput {
  slug: string;
  name: string;
  defaultLanguage?: string;
}

export interface CreateUserInput {
  username: string;
  displayName: string;
  givenName?: string | null;
  familyName?: string | null;
  role: UserRole;
  roles?: UserRole[];
  email?: string | null;
  phone?: string | null;
  preferredLanguage?: string | null;
  passwordHash?: string | null;
  customerId?: string | null;
  employeeId?: string | null;
  externalSource?: string | null;
  externalId?: string | null;
}

export function createAuthRepo(db: ChecklistDb) {
  return {
    async createTenant(input: CreateTenantInput) {
      const [row] = await db
        .insert(tenants)
        .values({
          slug: input.slug,
          name: input.name,
          defaultLanguage: input.defaultLanguage ?? 'en',
        })
        .returning();
      return row!;
    },

    async findTenantBySlug(slug: string) {
      const [row] = await db.select().from(tenants).where(eq(tenants.slug, slug)).limit(1);
      return row ?? null;
    },

    async findTenantById(id: string) {
      const [row] = await db.select().from(tenants).where(eq(tenants.id, id)).limit(1);
      return row ?? null;
    },

    async updateTenantDurationSettings(
      tenantId: string,
      patch: {
        baselineOccupants: number;
        extraMinutesPerOccupant: number;
        extraMinutesPerPet: number;
      },
    ) {
      const [row] = await db
        .update(tenants)
        .set({
          baselineOccupants: patch.baselineOccupants,
          extraMinutesPerOccupant: patch.extraMinutesPerOccupant,
          extraMinutesPerPet: patch.extraMinutesPerPet,
          updatedAt: new Date(),
        })
        .where(eq(tenants.id, tenantId))
        .returning();
      return row ?? null;
    },

    async createUser(tenantId: string, input: CreateUserInput) {
      const mergedRoles = Array.from(new Set<UserRole>([input.role, ...(input.roles ?? [])]));
      const [row] = await db
        .insert(users)
        .values({
          tenantId,
          username: input.username,
          displayName: input.displayName,
          givenName: input.givenName ?? null,
          familyName: input.familyName ?? null,
          role: input.role,
          roles: mergedRoles,
          email: input.email ?? null,
          phone: input.phone ?? null,
          preferredLanguage: input.preferredLanguage ?? null,
          passwordHash: input.passwordHash ?? null,
          customerId: input.customerId ?? null,
          employeeId: input.employeeId ?? null,
          externalSource: input.externalSource ?? null,
          externalId: input.externalId ?? null,
          activatedAt: input.passwordHash ? new Date() : null,
        })
        .returning();
      return row!;
    },

    async findUserById(tenantId: string, userId: string) {
      const [row] = await db
        .select()
        .from(users)
        .where(and(eq(users.tenantId, tenantId), eq(users.id, userId)))
        .limit(1);
      return row ?? null;
    },

    async findUserByUsername(tenantId: string, username: string) {
      const [row] = await db
        .select()
        .from(users)
        .where(and(eq(users.tenantId, tenantId), eq(users.username, username)))
        .limit(1);
      return row ?? null;
    },

    async listUsers(tenantId: string, role?: UserRole) {
      const cond = role
        ? and(eq(users.tenantId, tenantId), sql`${role} = ANY(${users.roles})`)
        : eq(users.tenantId, tenantId);
      return db.select().from(users).where(cond).orderBy(users.username);
    },

    async updateUserRoles(
      tenantId: string,
      userId: string,
      input: { role: UserRole; roles: UserRole[]; customerId?: string | null; employeeId?: string | null },
    ) {
      const mergedRoles = Array.from(new Set<UserRole>([input.role, ...input.roles]));
      const now = new Date();
      const [row] = await db
        .update(users)
        .set({
          role: input.role,
          roles: mergedRoles,
          ...(input.customerId !== undefined ? { customerId: input.customerId } : {}),
          ...(input.employeeId !== undefined ? { employeeId: input.employeeId } : {}),
          updatedAt: now,
        })
        .where(and(eq(users.tenantId, tenantId), eq(users.id, userId)))
        .returning();
      return row ?? null;
    },

    async activateUserPassword(tenantId: string, userId: string, passwordHash: string) {
      const now = new Date();
      const [row] = await db
        .update(users)
        .set({ passwordHash, activatedAt: now, isActive: true, updatedAt: now })
        .where(and(eq(users.tenantId, tenantId), eq(users.id, userId)))
        .returning();
      return row ?? null;
    },

    async updatePreferredLanguage(tenantId: string, userId: string, preferredLanguage: string | null) {
      const [row] = await db
        .update(users)
        .set({ preferredLanguage, updatedAt: new Date() })
        .where(and(eq(users.tenantId, tenantId), eq(users.id, userId)))
        .returning();
      return row ?? null;
    },

    async deactivateUser(tenantId: string, userId: string) {
      const [row] = await db
        .update(users)
        .set({ isActive: false, updatedAt: new Date() })
        .where(and(eq(users.tenantId, tenantId), eq(users.id, userId)))
        .returning();
      return row ?? null;
    },

    async createActivationOtp(
      tenantId: string,
      input: { userId: string; otpHash: string; expiresAt: Date; createdByUserId?: string | null },
    ) {
      const [row] = await db
        .insert(userActivationOtps)
        .values({
          tenantId,
          userId: input.userId,
          otpHash: input.otpHash,
          expiresAt: input.expiresAt,
          createdByUserId: input.createdByUserId ?? null,
        })
        .returning();
      return row!;
    },

    async findActiveOtp(tenantId: string, userId: string, now: Date = new Date()) {
      const [row] = await db
        .select()
        .from(userActivationOtps)
        .where(
          and(
            eq(userActivationOtps.tenantId, tenantId),
            eq(userActivationOtps.userId, userId),
            isNull(userActivationOtps.usedAt),
            gt(userActivationOtps.expiresAt, now),
          ),
        )
        .orderBy(desc(userActivationOtps.createdAt))
        .limit(1);
      return row ?? null;
    },

    async markOtpUsed(tenantId: string, otpId: string, usedAt: Date = new Date()) {
      const [row] = await db
        .update(userActivationOtps)
        .set({ usedAt })
        .where(and(eq(userActivationOtps.tenantId, tenantId), eq(userActivationOtps.id, otpId)))
        .returning();
      return row ?? null;
    },

    async createSession(
      tenantId: string,
      input: { userId: string; refreshTokenHash: string; expiresAt: Date; userAgent?: string | null },
    ) {
      const [row] = await db
        .insert(userSessions)
        .values({
          tenantId,
          userId: input.userId,
          refreshTokenHash: input.refreshTokenHash,
          expiresAt: input.expiresAt,
          userAgent: input.userAgent ?? null,
        })
        .returning();
      return row!;
    },

    async findActiveSessionByHash(refreshTokenHash: string, now: Date = new Date()) {
      const [row] = await db
        .select()
        .from(userSessions)
        .where(
          and(
            eq(userSessions.refreshTokenHash, refreshTokenHash),
            isNull(userSessions.revokedAt),
            gt(userSessions.expiresAt, now),
          ),
        )
        .limit(1);
      return row ?? null;
    },

    async revokeSession(tenantId: string, sessionId: string) {
      const [row] = await db
        .update(userSessions)
        .set({ revokedAt: new Date() })
        .where(and(eq(userSessions.tenantId, tenantId), eq(userSessions.id, sessionId)))
        .returning();
      return row ?? null;
    },

    async revokeAllUserSessions(tenantId: string, userId: string) {
      await db
        .update(userSessions)
        .set({ revokedAt: new Date() })
        .where(
          and(
            eq(userSessions.tenantId, tenantId),
            eq(userSessions.userId, userId),
            isNull(userSessions.revokedAt),
          ),
        );
    },

    ...createUserAccountRepo(db),
  };
}

export type AuthRepo = ReturnType<typeof createAuthRepo>;
