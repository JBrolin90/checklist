import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import {
  CLOCK_EVENT_SOURCES,
  attachJobAddonRequestSchema,
  createJobNoteRequestSchema,
  createJobRequestSchema,
  signOffJobRequestSchema,
  toggleChecklistItemRequestSchema,
} from '@checklist/shared';
import type { ApiContext } from '../../types.js';
import { assertUuid, parseOrThrow } from '../../http-errors.js';
import { assertJobAccess, getAuthUser, requireRole } from '../auth/guard.js';
import { resolveViewerLanguage } from '../translations/service.js';
import { sanitizeJobDtoForActor, sanitizeJobSummaryForActor } from './sanitizer.js';
import { registerDispatchHintsRoute } from './dispatch-hints-route.js';

const localClockMetaSchema = z.object({
  source: z.enum(CLOCK_EVENT_SOURCES),
  location: z
    .object({
      latitude: z.number().min(-90).max(90),
      longitude: z.number().min(-180).max(180),
      accuracyMeters: z.number().nonnegative().optional(),
    })
    .optional(),
});

const timeActionSchema = z.object({
  action: z.enum(['start', 'stop']),
  metadata: localClockMetaSchema.default({ source: 'manual_mobile' }),
});

const jobListQuerySchema = z.object({
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must use YYYY-MM-DD format')
    .optional(),
  scope: z.enum(['date', 'active']).optional(),
  lang: z.string().optional(),
  locale: z.string().optional(),
});

function buildJobAccessDeps(ctx: ApiContext) {
  return {
    findJobById: ctx.repos.job.findJobById,
    findSiteById: ctx.repos.master.findSiteById,
    isEmployeeAssigned: ctx.repos.job.isEmployeeAssigned,
  };
}

export async function registerJobRoutes(app: FastifyInstance, ctx: ApiContext): Promise<void> {
  const accessDeps = buildJobAccessDeps(ctx);

  app.post(
    '/api/v1/jobs',
    { preHandler: requireRole('ops_lead', 'sys_admin') },
    async (request, reply) => {
      const actor = getAuthUser(request);
      const body = parseOrThrow(createJobRequestSchema, request.body);
      const created = await ctx.jobService.createJob(actor.tenantId, body);
      return reply.status(201).send(created);
    },
  );

  app.get(
    '/api/v1/my-jobs/today',
    { preHandler: requireRole('employee') },
    async (request) => {
      const actor = getAuthUser(request);
      const query = parseOrThrow(jobListQuerySchema, request.query ?? {});
      const viewerLang = resolveViewerLanguage(
        query.lang ?? query.locale,
        actor.preferredLanguage,
        request.headers['accept-language'],
      );
      const jobs = await ctx.jobService.getMyJobsToday(
        actor.tenantId,
        actor.userId,
        query.date,
        viewerLang,
      );
      return {
        viewerLanguage: viewerLang,
        serverTimestamp: ctx.clock.now().toISOString(),
        jobs: jobs.map((j) => sanitizeJobDtoForActor(actor, j)),
      };
    },
  );

  app.get('/api/v1/jobs', async (request) => {
    const actor = getAuthUser(request);
    const query = parseOrThrow(jobListQuerySchema, request.query ?? {});
    const jobs = await ctx.jobService.listJobsForActor(actor, query.date, query.scope);
    return {
      serverTimestamp: ctx.clock.now().toISOString(),
      jobs: jobs.map((j) => sanitizeJobSummaryForActor(actor, j)),
    };
  });

  app.get('/api/v1/jobs/:jobId', async (request) => {
    const actor = getAuthUser(request);
    const { jobId } = request.params as { jobId: string };
    assertUuid(jobId, 'jobId');
    await assertJobAccess(accessDeps, actor, jobId);

    const query = parseOrThrow(jobListQuerySchema, request.query ?? {});
    const viewerLang = resolveViewerLanguage(
      query.lang ?? query.locale,
      actor.preferredLanguage,
      request.headers['accept-language'],
    );
    const job = await ctx.jobService.getJobDetail(actor.tenantId, jobId, viewerLang);
    return { viewerLanguage: viewerLang, job: sanitizeJobDtoForActor(actor, job) };
  });

  app.delete(
    '/api/v1/jobs/:jobId',
    { preHandler: requireRole('ops_lead', 'sys_admin') },
    async (request) => {
      const actor = getAuthUser(request);
      const { jobId } = request.params as { jobId: string };
      assertUuid(jobId, 'jobId');
      return ctx.jobService.deleteJob(actor.tenantId, jobId);
    },
  );

  app.post(
    '/api/v1/jobs/:jobId/addons',
    { preHandler: requireRole('ops_lead', 'sys_admin') },
    async (request, reply) => {
      const actor = getAuthUser(request);
      const { jobId } = request.params as { jobId: string };
      assertUuid(jobId, 'jobId');
      const body = parseOrThrow(attachJobAddonRequestSchema, request.body);
      const addon = await ctx.jobService.attachAddonToJob(actor.tenantId, jobId, body, actor.userId);
      return reply.status(201).send({ addon });
    },
  );

  app.patch(
    '/api/v1/jobs/:jobId/items/:itemId',
    { preHandler: requireRole('employee', 'ops_lead', 'sys_admin') },
    async (request) => {
      const actor = getAuthUser(request);
      const { jobId, itemId } = request.params as { jobId: string; itemId: string };
      assertUuid(jobId, 'jobId');
      assertUuid(itemId, 'itemId');
      await assertJobAccess(accessDeps, actor, jobId);

      const body = parseOrThrow(toggleChecklistItemRequestSchema, request.body);
      return ctx.jobService.toggleItem(
        actor.tenantId,
        jobId,
        itemId,
        actor.userId,
        body.isCompleted,
      );
    },
  );

  app.post(
    '/api/v1/jobs/:jobId/notes',
    { preHandler: requireRole('employee', 'ops_lead', 'sys_admin') },
    async (request, reply) => {
      const actor = getAuthUser(request);
      const { jobId } = request.params as { jobId: string };
      assertUuid(jobId, 'jobId');
      await assertJobAccess(accessDeps, actor, jobId);

      const body = parseOrThrow(createJobNoteRequestSchema, request.body);
      const query = parseOrThrow(jobListQuerySchema, request.query ?? {});
      const viewerLang = resolveViewerLanguage(
        query.lang ?? query.locale,
        actor.preferredLanguage,
        request.headers['accept-language'],
      );
      const note = await ctx.jobService.addNote(
        actor.tenantId,
        jobId,
        actor.userId,
        body,
        viewerLang,
      );
      return reply.status(201).send({ note });
    },
  );

  app.post(
    '/api/v1/jobs/:jobId/time',
    { preHandler: requireRole('employee') },
    async (request, reply) => {
      const actor = getAuthUser(request);
      const { jobId } = request.params as { jobId: string };
      assertUuid(jobId, 'jobId');
      await assertJobAccess(accessDeps, actor, jobId);

      const body = parseOrThrow(timeActionSchema, request.body);
      const timeEntry = await ctx.jobService.recordTimeAction(
        actor.tenantId,
        jobId,
        actor.userId,
        body.action,
        body.metadata,
      );
      return reply.status(body.action === 'start' ? 201 : 200).send({ timeEntry });
    },
  );

  app.post(
    '/api/v1/jobs/:jobId/signoff',
    { preHandler: requireRole('customer') },
    async (request) => {
      const actor = getAuthUser(request);
      const { jobId } = request.params as { jobId: string };
      assertUuid(jobId, 'jobId');
      await assertJobAccess(accessDeps, actor, jobId);

      parseOrThrow(signOffJobRequestSchema, request.body ?? {});
      const job = await ctx.jobService.signOffJob(actor.tenantId, jobId, actor.userId);
      return { job };
    },
  );

  app.get('/api/v1/jobs/:jobId/events', async (request, reply) => {
    const actor = getAuthUser(request);
    const { jobId } = request.params as { jobId: string };
    assertUuid(jobId, 'jobId');
    await assertJobAccess(accessDeps, actor, jobId);

    reply.hijack();
    reply.raw.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
    });
    reply.raw.write(
      `event: heartbeat\ndata: ${JSON.stringify({
        type: 'heartbeat',
        serverTimestamp: ctx.clock.now().toISOString(),
      })}\n\n`,
    );

    ctx.sseHub.subscribe(actor.tenantId, jobId, reply.raw);
  });

  await registerDispatchHintsRoute(app, ctx);
}
