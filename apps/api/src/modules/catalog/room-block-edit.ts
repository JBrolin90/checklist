import type { FastifyInstance } from 'fastify';
import { and, eq } from 'drizzle-orm';
import { roomBlockItemLinks, roomBlocks, type UpsertTranslationInput } from '@checklist/db';
import { hashSourceText } from '@checklist/llm';
import type { SupportedLocale } from '@checklist/shared';
import type { ApiContext } from '../../types.js';
import { assertUuid, notFound } from '../../http-errors.js';
import { requireRole, getAuthUser } from '../auth/guard.js';

export interface CanonicalRoomBlockTexts {
  sourceLanguage: string;
  name: string;
  description: string | null;
  instructions: string | null;
  prerequisites: string | null;
}

export function buildRoomBlockManualTranslations(
  existing: CanonicalRoomBlockTexts,
  editingLanguage: SupportedLocale,
  edited: {
    name?: string;
    description?: string | null;
    instructions?: string | null;
    prerequisites?: string | null;
  },
): UpsertTranslationInput[] {
  const entries: UpsertTranslationInput[] = [];
  const push = (
    contextType: UpsertTranslationInput['contextType'],
    canonical: string | null,
    next: string | null | undefined,
  ) => {
    if (!canonical || !next || next.trim().length === 0) return;
    entries.push({
      contextType,
      sourceLanguage: existing.sourceLanguage,
      targetLanguage: editingLanguage,
      sourceTextSha256: hashSourceText(canonical),
      sourceText: canonical,
      translatedText: next.trim(),
      modelName: 'manual-edit',
      source: 'manual',
    });
  };

  push('checklist_section', existing.name, edited.name);
  push('checklist_instruction', existing.description, edited.description);
  push('checklist_instruction', existing.instructions, edited.instructions);
  push('checklist_prerequisite', existing.prerequisites, edited.prerequisites);
  return entries;
}

export async function registerDeleteRoomBlockRoute(
  app: FastifyInstance,
  ctx: ApiContext,
): Promise<void> {
  app.delete(
    '/api/v1/room-blocks/:blockId',
    { preHandler: requireRole('ops_lead', 'sys_admin') },
    async (request) => {
      const actor = getAuthUser(request);
      const { blockId } = request.params as { blockId: string };
      assertUuid(blockId, 'blockId');

      return ctx.db.transaction(async (tx) => {
        const [updated] = await tx
          .update(roomBlocks)
          .set({ isActive: false, updatedAt: new Date() })
          .where(and(eq(roomBlocks.tenantId, actor.tenantId), eq(roomBlocks.id, blockId)))
          .returning();
        if (!updated) throw notFound('Room block not found');

        const removedLinks = await tx
          .delete(roomBlockItemLinks)
          .where(
            and(
              eq(roomBlockItemLinks.tenantId, actor.tenantId),
              eq(roomBlockItemLinks.roomBlockId, blockId),
            ),
          )
          .returning();

        return {
          deleted: true,
          blockId,
          unlinkedItemsCount: removedLinks.length,
        };
      });
    },
  );
}
