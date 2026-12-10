import type { FastifyInstance } from 'fastify';
import type { JobPhotoDto } from '@checklist/shared';
import type { ApiContext } from '../../types.js';
import { assertUuid, badRequest, notFound } from '../../http-errors.js';
import { assertJobAccess, getAuthUser, requireRole } from '../auth/guard.js';

export async function registerMediaRoutes(app: FastifyInstance, ctx: ApiContext): Promise<void> {
  const accessDeps = {
    findJobById: ctx.repos.job.findJobById,
    findSiteById: ctx.repos.master.findSiteById,
    isEmployeeAssigned: ctx.repos.job.isEmployeeAssigned,
  };

  /**
   * Append-only immutable JPEG exception photo upload.
   * Intentionally provides NO DELETE endpoint for employees.
   */
  app.post(
    '/api/v1/jobs/:jobId/photos',
    { preHandler: requireRole('employee', 'ops_lead', 'sys_admin') },
    async (request, reply) => {
      const actor = getAuthUser(request);
      const { jobId } = request.params as { jobId: string };
      assertUuid(jobId, 'jobId');
      await assertJobAccess(accessDeps, actor, jobId);

      const file = await request.file();
      if (!file) {
        throw badRequest('Multipart JPEG file upload is required');
      }
      if (file.mimetype !== 'image/jpeg' && file.mimetype !== 'image/jpg') {
        throw badRequest('Only image/jpeg photos are accepted');
      }

      const buffer = await file.toBuffer();
      if (buffer.length === 0) {
        throw badRequest('Uploaded image is empty');
      }

      const itemField = file.fields.jobChecklistItemId;
      let jobChecklistItemId: string | null = null;
      if (itemField && 'value' in itemField && typeof itemField.value === 'string' && itemField.value) {
        assertUuid(itemField.value, 'jobChecklistItemId');
        jobChecklistItemId = itemField.value;
      }

      const stored = await ctx.storageProvider.put(
        actor.tenantId,
        `jobs/${jobId}`,
        buffer,
        'image/jpeg',
      );

      const photo = await ctx.repos.execution.addJobPhoto(actor.tenantId, {
        jobId,
        jobChecklistItemId,
        uploadedByUserId: actor.userId,
        storageKey: stored.storageKey,
        mimeType: stored.mimeType,
        sizeBytes: stored.sizeBytes,
        sha256: stored.sha256,
      });

      const dto: JobPhotoDto = {
        id: photo.id,
        jobId: photo.jobId,
        jobChecklistItemId: photo.jobChecklistItemId,
        uploadedByUserId: photo.uploadedByUserId,
        mimeType: 'image/jpeg',
        sizeBytes: photo.sizeBytes,
        sha256: photo.sha256,
        url: `/api/v1/jobs/${jobId}/photos/${photo.id}`,
        createdAt: photo.createdAt.toISOString(),
      };

      ctx.sseHub.broadcast(actor.tenantId, jobId, {
        type: 'photo_added',
        jobId,
        photo: dto,
        occurredAt: dto.createdAt,
      });

      return reply.status(201).send({ photo: dto });
    },
  );

  app.get('/api/v1/jobs/:jobId/photos/:photoId', async (request, reply) => {
    const actor = getAuthUser(request);
    const { jobId, photoId } = request.params as { jobId: string; photoId: string };
    assertUuid(jobId, 'jobId');
    assertUuid(photoId, 'photoId');
    await assertJobAccess(accessDeps, actor, jobId);

    const photos = await ctx.repos.execution.listJobPhotos(actor.tenantId, jobId);
    const photo = photos.find((p) => p.id === photoId);
    if (!photo) {
      throw notFound('Photo not found');
    }

    const stream = await ctx.storageProvider.getStream(photo.storageKey);
    return reply.header('Content-Type', 'image/jpeg').send(stream);
  });
}
