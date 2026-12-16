import {
  boolean,
  index,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { tenants, users } from './core.js';

export type TranslationContextType =
  | 'checklist_item'
  | 'checklist_section'
  | 'checklist_instruction'
  | 'checklist_prerequisite'
  | 'addon_name'
  | 'employee_note'
  | 'ui_string'
  | 'job_type';
export type TranslationSource = 'llm' | 'manual';
export type SyncRunStatus = 'running' | 'succeeded' | 'failed';

export const translationCache = pgTable(
  'translation_cache',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    contextType: text('context_type').$type<TranslationContextType>().notNull(),
    sourceLanguage: text('source_language').notNull(),
    targetLanguage: text('target_language').notNull(),
    sourceTextSha256: text('source_text_sha256').notNull(),
    sourceText: text('source_text').notNull(),
    translatedText: text('translated_text').notNull(),
    modelName: text('model_name').notNull(),
    source: text('source').$type<TranslationSource>().notNull().default('llm'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('uq_translation_cache_key').on(
      t.tenantId,
      t.contextType,
      t.sourceLanguage,
      t.targetLanguage,
      t.sourceTextSha256,
    ),
  ],
);

export const syncRuns = pgTable(
  'sync_runs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    externalSource: text('external_source').notNull(),
    dryRun: boolean('dry_run').notNull().default(false),
    status: text('status').$type<SyncRunStatus>().notNull(),
    summary: jsonb('summary').$type<Record<string, unknown>>(),
    errorMessage: text('error_message'),
    startedAt: timestamp('started_at', { withTimezone: true }).notNull().defaultNow(),
    finishedAt: timestamp('finished_at', { withTimezone: true }),
  },
  (t) => [index('idx_sync_runs_tenant_started').on(t.tenantId, t.startedAt)],
);

export const notifications = pgTable(
  'notifications',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    recipientRole: text('recipient_role'),
    recipientUserId: uuid('recipient_user_id').references(() => users.id, {
      onDelete: 'cascade',
    }),
    kind: text('kind').notNull(),
    title: text('title').notNull(),
    body: text('body').notNull(),
    entityType: text('entity_type'),
    entityId: uuid('entity_id'),
    readAt: timestamp('read_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('idx_notifications_tenant_role').on(t.tenantId, t.recipientRole),
    index('idx_notifications_tenant_user').on(t.tenantId, t.recipientUserId),
  ],
);
