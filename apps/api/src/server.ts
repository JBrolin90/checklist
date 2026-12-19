import Fastify, { type FastifyInstance } from 'fastify';
import cors from '@fastify/cors';
import multipart from '@fastify/multipart';
import type { Pool } from 'pg';
import {
  createAuthRepo,
  createCatalogRepo,
  createDb,
  createDbPool,
  createExecutionRepo,
  createJobRepo,
  createLibraryRepo,
  createMasterDataRepo,
  createRetentionRepo,
  createSiteStructureRepo,
  createSyncRepo,
  createTemplateRepo,
  createTranslationRepo,
} from '@checklist/db';
import {
  OpenAiCompatibleTranslationProvider,
  type TranslationProvider,
} from '@checklist/llm';
import { LocalDiskStorageProvider, type StorageProvider } from '@checklist/storage';
import { parseTemplateBuffer } from '@checklist/template-import';
import { DefaultTimeTrackingProvider } from '@checklist/time-tracking';
import { loadConfig, type ApiConfig } from './config.js';
import { handleApiError } from './http-errors.js';
import { buildOpenApiDocument } from './openapi.js';
import {
  systemClock,
  type ApiContext,
  type Clock,
  type MasterDataSyncProvider,
  type TemplateDocumentParser,
} from './types.js';
import { TokenService } from './modules/auth/tokens.js';
import { createRequireAuth } from './modules/auth/guard.js';
import { registerAuthRoutes } from './modules/auth/routes.js';
import { registerMasterDataRoutes } from './modules/master-data/routes.js';
import { registerTemplateRoutes } from './modules/templates/routes.js';
import { TranslationOrchestrator } from './modules/translations/service.js';
import { SseHub } from './modules/realtime/sse-hub.js';
import { DbTimeEntryStore } from './modules/jobs/time-store.js';
import { JobService } from './modules/jobs/service.js';
import { registerJobRoutes } from './modules/jobs/routes.js';
import { registerMediaRoutes } from './modules/media/routes.js';
import { RetentionService } from './modules/retention/service.js';
import { registerRetentionRoutes } from './modules/retention/routes.js';
import { registerAdminRoutes } from './modules/admin/routes.js';
import { registerCatalogRoutes } from './modules/catalog/routes.js';
import { registerLibraryRoutes } from './modules/library/routes.js';
import { registerDeleteCatalogItemRoute } from './modules/library/delete-item-route.js';
import { registerEntitySanitizeRoutes } from './modules/library/sanitize-entities-route.js';
import { registerSiteStructureRoutes } from './modules/catalog/site-structure-routes.js';

export interface BuildServerDeps {
  config?: Partial<ApiConfig>;
  pool?: Pool;
  translationProvider?: TranslationProvider;
  storageProvider?: StorageProvider;
  masterDataSyncProvider?: MasterDataSyncProvider;
  templateDocumentParser?: TemplateDocumentParser;
  clock?: Clock;
  logger?: boolean;
}

export interface BuiltServer {
  app: FastifyInstance;
  ctx: ApiContext;
  close(): Promise<void>;
}

export async function buildServer(deps: BuildServerDeps = {}): Promise<BuiltServer> {
  const config = loadConfig(deps.config);
  const clock = deps.clock ?? systemClock;
  const ownsPool = !deps.pool;
  const pool =
    deps.pool ??
    createDbPool({
      connectionString: config.databaseUrl,
      schema: config.databaseSchema,
    });
  const db = createDb(pool);

  const repos = {
    auth: createAuthRepo(db),
    master: createMasterDataRepo(db),
    template: createTemplateRepo(db),
    catalog: createCatalogRepo(db),
    library: createLibraryRepo(db),
    siteStructure: createSiteStructureRepo(db),
    job: createJobRepo(db),
    execution: createExecutionRepo(db),
    translation: createTranslationRepo(db),
    retention: createRetentionRepo(db),
    sync: createSyncRepo(db),
  };

  const storageProvider =
    deps.storageProvider ??
    new LocalDiskStorageProvider({
      rootDir: config.photoStorageDir,
      now: () => clock.now(),
    });

  const fallbackLlm = config.llmFallback
    ? {
        baseUrl: config.llmFallback.baseUrl,
        apiKey: config.llmFallback.apiKey || undefined,
        model: config.llmFallback.model,
        timeoutMs: config.llmFallback.timeoutMs,
      }
    : undefined;

  const translationProvider =
    deps.translationProvider ??
    new OpenAiCompatibleTranslationProvider({
      baseUrl: config.llmBaseUrl,
      apiKey: config.llmApiKey || undefined,
      model: config.llmModel,
      timeoutMs: config.llmTimeoutMs,
      ...(fallbackLlm ? { fallback: fallbackLlm } : {}),
    });

  const translationOrchestrator = new TranslationOrchestrator(
    repos.translation,
    translationProvider,
  );
  const timeTrackingProvider = new DefaultTimeTrackingProvider(
    new DbTimeEntryStore(repos.execution),
    { now: () => clock.now() },
  );
  const sseHub = new SseHub();
  const tokens = new TokenService(config.jwtSecret, config.refreshSecret, clock);

  const jobService = new JobService({
    repos,
    translations: translationOrchestrator,
    timeTracking: timeTrackingProvider,
    sseHub,
    clock,
  });

  const retentionService = new RetentionService({
    repo: repos.retention,
    storage: storageProvider,
    clock,
    policy: {
      warnMonths: config.retentionWarnMonths,
      inactivateMonths: config.retentionInactivateMonths,
      purgeYears: config.retentionPurgeYears,
    },
  });

  const templateDocumentParser: TemplateDocumentParser =
    deps.templateDocumentParser ??
    ((buffer, filename, options) =>
      parseTemplateBuffer(buffer, filename, {
        baseUrl: config.llmBaseUrl,
        apiKey: config.llmApiKey || undefined,
        model: config.llmModel,
        timeoutMs: fallbackLlm
          ? Math.max(config.llmTimeoutMs, 45_000)
          : Math.max(config.llmTimeoutMs, 120_000),
        ...(fallbackLlm
          ? {
              fallback: {
                ...fallbackLlm,
                timeoutMs: Math.max(fallbackLlm.timeoutMs, 120_000),
              },
            }
          : {}),
        ...options,
      }));

  const ctx: ApiContext = {
    config,
    pool,
    db,
    repos,
    clock,
    tokens,
    sseHub,
    storageProvider,
    translationProvider,
    translationOrchestrator,
    timeTrackingProvider,
    jobService,
    retentionService,
    masterDataSyncProvider: deps.masterDataSyncProvider,
    templateDocumentParser,
  };

  const app = Fastify({
    logger:
      deps.logger === false
        ? false
        : {
            level: config.nodeEnv === 'production' ? 'info' : 'debug',
            redact: {
              paths: [
                'req.headers.authorization',
                '*.password',
                '*.newPassword',
                '*.otp',
                '*.authorization',
                '*.refreshToken',
                'password',
                'newPassword',
                'otp',
                'authorization',
                'refreshToken',
              ],
              censor: '[REDACTED]',
            },
          },
  });

  app.setErrorHandler(handleApiError);
  await app.register(cors, { origin: true, credentials: true });
  await app.register(multipart, { limits: { fileSize: 15 * 1024 * 1024, files: 1 } });

  // Global fail-closed authentication preHandler for all non-public routes
  app.addHook('preHandler', createRequireAuth(ctx));

  app.get('/health', async () => ({
    status: 'ok',
    timestamp: clock.now().toISOString(),
  }));

  app.get('/ready', async (_request, reply) => {
    try {
      await pool.query('SELECT 1');
      await storageProvider.exists('__ready_probe__');
      return { status: 'ready', timestamp: clock.now().toISOString() };
    } catch (err) {
      return reply.status(503).send({
        status: 'not_ready',
        error: err instanceof Error ? err.message : 'Dependency check failed',
      });
    }
  });

  app.get('/openapi.json', async () => buildOpenApiDocument());

  await registerAuthRoutes(app, ctx);
  await registerMasterDataRoutes(app, ctx);
  await registerTemplateRoutes(app, ctx);
  await registerCatalogRoutes(app, ctx);
  await registerLibraryRoutes(app, ctx);
  await registerDeleteCatalogItemRoute(app, ctx);
  await registerEntitySanitizeRoutes(app, ctx);
  await registerSiteStructureRoutes(app, ctx);
  await registerJobRoutes(app, ctx);
  await registerMediaRoutes(app, ctx);
  await registerRetentionRoutes(app, ctx);
  await registerAdminRoutes(app, ctx);

  return {
    app,
    ctx,
    async close() {
      sseHub.closeAll();
      await app.close();
      if (ownsPool) {
        await pool.end();
      }
    },
  };
}
