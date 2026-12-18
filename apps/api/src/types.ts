import type { Pool } from 'pg';
import type {
  AuthRepo,
  CatalogRepo,
  ChecklistDb,
  ExecutionRepo,
  JobRepo,
  LibraryRepo,
  MasterDataRepo,
  RetentionRepo,
  SiteStructureRepo,
  SyncRepo,
  TemplateRepo,
  TranslationRepo,
} from '@checklist/db';
import type { TranslationProvider } from '@checklist/llm';
import type { StorageProvider } from '@checklist/storage';
import type { SupportedLocale, UserRole } from '@checklist/shared';
import type { CanonicalTemplateImport } from '@checklist/template-import';
import type { TimeTrackingProvider } from '@checklist/time-tracking';
import type { ApiConfig } from './config.js';
import type { TokenService } from './modules/auth/tokens.js';
import type { SseHub } from './modules/realtime/sse-hub.js';
import type { TranslationOrchestrator } from './modules/translations/service.js';
import type { JobService } from './modules/jobs/service.js';
import type { RetentionService } from './modules/retention/service.js';

export interface Clock {
  now(): Date;
}

export const systemClock: Clock = {
  now: () => new Date(),
};

export interface MasterDataSyncOptions {
  dryRun: boolean;
  activeWindowDays?: number;
}

export interface MasterDataSyncResult {
  runId?: string;
  dryRun: boolean;
  summary: Record<string, unknown>;
}

export interface MasterDataSyncProvider {
  sync(tenantId: string, options: MasterDataSyncOptions): Promise<MasterDataSyncResult>;
}

export interface AuthUser {
  userId: string;
  tenantId: string;
  username: string;
  displayName: string;
  role: UserRole;
  roles: UserRole[];
  customerId: string | null;
  preferredLanguage: SupportedLocale | null;
}

export interface ApiRepos {
  auth: AuthRepo;
  master: MasterDataRepo;
  template: TemplateRepo;
  catalog: CatalogRepo;
  library: LibraryRepo;
  siteStructure: SiteStructureRepo;
  job: JobRepo;
  execution: ExecutionRepo;
  translation: TranslationRepo;
  retention: RetentionRepo;
  sync: SyncRepo;
}

export interface TemplateDocumentParseOptions {
  templateName?: string;
  defaultSourceLanguage?: SupportedLocale;
  availableJobTypes?: Array<{ code: string; name: string }>;
}

export type TemplateDocumentParser = (
  buffer: Buffer,
  filename: string,
  options: TemplateDocumentParseOptions,
) => Promise<{ extractedFormat: string; draft: CanonicalTemplateImport }>;

export interface ApiContext {
  config: ApiConfig;
  pool: Pool;
  db: ChecklistDb;
  repos: ApiRepos;
  clock: Clock;
  tokens: TokenService;
  sseHub: SseHub;
  storageProvider: StorageProvider;
  translationProvider: TranslationProvider;
  translationOrchestrator: TranslationOrchestrator;
  timeTrackingProvider: TimeTrackingProvider;
  jobService: JobService;
  retentionService: RetentionService;
  masterDataSyncProvider?: MasterDataSyncProvider;
  templateDocumentParser: TemplateDocumentParser;
}

declare module 'fastify' {
  interface FastifyRequest {
    authUser?: AuthUser;
  }
}
