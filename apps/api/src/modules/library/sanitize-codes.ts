import { and, eq } from 'drizzle-orm';
import { catalogItems } from '@checklist/db';
import type { ApiContext } from '../../types.js';
import { sanitizeCatalogCode } from './sanitize-prompts.js';

export type TxClient = Parameters<Parameters<ApiContext['db']['transaction']>[0]>[0];

export function pickUniqueCode(desired: string, usedCodes: Set<string>, allowOwnCode?: string): string {
  const base = sanitizeCatalogCode(desired, 'item');
  if (base === allowOwnCode || !usedCodes.has(base)) {
    usedCodes.add(base);
    return base;
  }
  for (let n = 2; n < 1000; n += 1) {
    const suffix = `_${n}`;
    const candidate = `${base.slice(0, 64 - suffix.length)}${suffix}`;
    if (!usedCodes.has(candidate)) {
      usedCodes.add(candidate);
      return candidate;
    }
  }
  const fallback = `${base.slice(0, 55)}_${Date.now().toString(36).slice(-8)}`;
  usedCodes.add(fallback);
  return fallback;
}

export async function freeInactiveCode(
  tx: TxClient,
  tenantId: string,
  desiredCode: string,
  itemsByCode: Map<string, { id: string; code: string; isActive: boolean }>,
  usedCodes: Set<string>,
  now: Date,
): Promise<boolean> {
  const owner = itemsByCode.get(desiredCode);
  if (!owner || owner.isActive) return false;
  const legacyCode = pickUniqueCode(
    `${desiredCode.slice(0, 50)}__old_${owner.id.slice(0, 6)}`,
    usedCodes,
  );
  await tx
    .update(catalogItems)
    .set({ code: legacyCode, updatedAt: now })
    .where(and(eq(catalogItems.tenantId, tenantId), eq(catalogItems.id, owner.id)));
  itemsByCode.delete(desiredCode);
  usedCodes.delete(desiredCode);
  owner.code = legacyCode;
  itemsByCode.set(legacyCode, owner);
  return true;
}
