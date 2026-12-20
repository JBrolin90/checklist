import { and, eq, sql } from 'drizzle-orm';
import type { ChecklistDb } from '../client.js';
import { tenants, users } from '../schema/core.js';

export interface UpdateUserProfilePatch {
  displayName?: string;
  givenName?: string | null;
  familyName?: string | null;
  email?: string | null;
  phone?: string | null;
  preferredLanguage?: string | null;
}

export function createUserAccountRepo(db: ChecklistDb) {
  return {
    async findUserByEmployeeId(tenantId: string, employeeId: string) {
      const [row] = await db
        .select()
        .from(users)
        .where(and(eq(users.tenantId, tenantId), eq(users.employeeId, employeeId)))
        .limit(1);
      return row ?? null;
    },

    async updateUserProfile(tenantId: string, userId: string, patch: UpdateUserProfilePatch) {
      const [row] = await db
        .update(users)
        .set({
          ...(patch.displayName !== undefined ? { displayName: patch.displayName } : {}),
          ...(patch.givenName !== undefined ? { givenName: patch.givenName } : {}),
          ...(patch.familyName !== undefined ? { familyName: patch.familyName } : {}),
          ...(patch.email !== undefined ? { email: patch.email } : {}),
          ...(patch.phone !== undefined ? { phone: patch.phone } : {}),
          ...(patch.preferredLanguage !== undefined
            ? { preferredLanguage: patch.preferredLanguage }
            : {}),
          updatedAt: new Date(),
        })
        .where(and(eq(users.tenantId, tenantId), eq(users.id, userId)))
        .returning();
      return row ?? null;
    },

    async deleteUser(tenantId: string, userId: string) {
      const [row] = await db
        .delete(users)
        .where(and(eq(users.tenantId, tenantId), eq(users.id, userId)))
        .returning();
      return row ?? null;
    },

    async adminUpdateUser(
      tenantId: string,
      userId: string,
      patch: { displayName?: string; preferredLanguage?: string | null; isActive?: boolean },
    ) {
      const [row] = await db
        .update(users)
        .set({
          ...(patch.displayName !== undefined ? { displayName: patch.displayName } : {}),
          ...(patch.preferredLanguage !== undefined
            ? { preferredLanguage: patch.preferredLanguage }
            : {}),
          ...(patch.isActive !== undefined ? { isActive: patch.isActive } : {}),
          updatedAt: new Date(),
        })
        .where(and(eq(users.tenantId, tenantId), eq(users.id, userId)))
        .returning();
      return row ?? null;
    },

    async updateUserPassword(tenantId: string, userId: string, passwordHash: string) {
      const [row] = await db
        .update(users)
        .set({
          passwordHash,
          activatedAt: sql`COALESCE(${users.activatedAt}, NOW())`,
          updatedAt: new Date(),
        })
        .where(and(eq(users.tenantId, tenantId), eq(users.id, userId)))
        .returning();
      return row ?? null;
    },

    async updateTenantHemsConfig(
      tenantId: string,
      patch: {
        hemsSqlHost?: string | null;
        hemsSqlPort?: number | null;
        hemsSqlDatabase?: string | null;
        hemsSqlUser?: string | null;
        hemsSqlPasswordEnc?: string | null;
        hemsSqlTrustCert?: boolean | null;
      },
    ) {
      const [row] = await db
        .update(tenants)
        .set({
          ...(patch.hemsSqlHost !== undefined ? { hemsSqlHost: patch.hemsSqlHost } : {}),
          ...(patch.hemsSqlPort !== undefined ? { hemsSqlPort: patch.hemsSqlPort } : {}),
          ...(patch.hemsSqlDatabase !== undefined
            ? { hemsSqlDatabase: patch.hemsSqlDatabase }
            : {}),
          ...(patch.hemsSqlUser !== undefined ? { hemsSqlUser: patch.hemsSqlUser } : {}),
          ...(patch.hemsSqlPasswordEnc !== undefined
            ? { hemsSqlPasswordEnc: patch.hemsSqlPasswordEnc }
            : {}),
          ...(patch.hemsSqlTrustCert !== undefined
            ? { hemsSqlTrustCert: patch.hemsSqlTrustCert }
            : {}),
          updatedAt: new Date(),
        })
        .where(eq(tenants.id, tenantId))
        .returning();
      return row ?? null;
    },
  };
}
