export {
  createDb,
  createDbPool,
  dbSchema,
  validateSchemaName,
  type ChecklistDb,
  type DbPoolOptions,
} from './client.js';

export {
  resetTestSchema,
  runMigrations,
  type MigrationResult,
} from './migrate.js';

export {
  customers,
  jobTypes,
  sites,
  tenants,
  userActivationOtps,
  userSessions,
  users,
  type CustomerStatus,
  type UserRole,
} from './schema/core.js';

export {
  checklistTemplates,
  jobAssignments,
  jobChecklistItems,
  jobItemEvents,
  jobNotes,
  jobPhotos,
  jobTimeEntries,
  jobs,
  siteItemOverrides,
  templateItems,
  templateJobTypes,
  type JobItemAction,
  type JobStatus,
  type OverrideType,
  type TimeClockMetadata,
} from './schema/checklist.js';

export {
  notifications,
  syncRuns,
  translationCache,
  type SyncRunStatus,
  type TranslationContextType,
  type TranslationSource,
} from './schema/system.js';

export {
  createAuthRepo,
  type AuthRepo,
  type CreateTenantInput,
  type CreateUserInput,
} from './repos/auth-repo.js';

export {
  createMasterDataRepo,
  type CreateCustomerInput,
  type CreateJobTypeInput,
  type CreateSiteInput,
  type MasterDataRepo,
} from './repos/master-data-repo.js';

export {
  createTemplateRepo,
  type CreateSiteOverrideInput,
  type CreateTemplateInput,
  type CreateTemplateItemInput,
  type ReplaceTemplateItemInput,
  type TemplateJobTypeLinkRecord,
  type TemplateRepo,
  type UpdateSiteOverrideInput,
} from './repos/template-repo.js';

export {
  createJobRepo,
  type CreateJobInput,
  type JobRepo,
  type SnapshotItemInput,
} from './repos/job-repo.js';

export {
  createExecutionRepo,
  type AddJobNoteInput,
  type AddJobPhotoInput,
  type ExecutionRepo,
} from './repos/execution-repo.js';

export {
  createTranslationRepo,
  type TranslationLookupKey,
  type TranslationRepo,
  type UpsertTranslationInput,
} from './repos/translation-repo.js';

export {
  createRetentionRepo,
  type CreateNotificationInput,
  type RetentionRepo,
} from './repos/retention-repo.js';

export { createSyncRepo, type SyncRepo } from './repos/sync-repo.js';
