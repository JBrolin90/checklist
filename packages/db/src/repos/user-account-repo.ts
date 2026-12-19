import { and, eq } from 'drizzle-orm';
import type { ChecklistDb } from '../client.js';
import { users } from '../schema/core.js';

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
  };
}
