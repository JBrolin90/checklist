import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import type {
  CalendarUnit,
  ChecklistItemOrigin,
  FrequencyType,
  JobPriceSnapshotDto,
  OverrideType,
  RoomCategory,
} from '@checklist/shared';
import { jobTypes, sites, tenants, users } from './core.js';

export type { OverrideType };
export type JobStatus = 'scheduled' | 'in_progress' | 'awaiting_signoff' | 'completed' | 'cancelled';
export type JobItemAction = 'completed' | 'uncompleted';

export interface TimeClockMetadata {
  source: 'manual_mobile' | 'manual_web' | 'gps_geofence';
  location?: { latitude: number; longitude: number; accuracyMeters?: number };
  note?: string;
}

export const checklistTemplates = pgTable('checklist_templates', {
  id: uuid('id').defaultRandom().primaryKey(),
  tenantId: uuid('tenant_id').notNull().references(() => tenants.id, { onDelete: 'cascade' }),
  jobTypeId: uuid('job_type_id').references(() => jobTypes.id, { onDelete: 'cascade' }),
  parentTemplateId: uuid('parent_template_id'),
  name: text('name').notNull(),
  description: text('description'),
  category: text('category').$type<RoomCategory>(),
  defaultSourceLanguage: text('default_source_language').notNull().default('sv'),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const templateJobTypes = pgTable(
  'template_job_types',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id').notNull().references(() => tenants.id, { onDelete: 'cascade' }),
    templateId: uuid('template_id')
      .notNull()
      .references(() => checklistTemplates.id, { onDelete: 'cascade' }),
    jobTypeId: uuid('job_type_id')
      .notNull()
      .references(() => jobTypes.id, { onDelete: 'cascade' }),
    isDefault: boolean('is_default').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('uq_template_job_types_tpl_jt').on(t.tenantId, t.templateId, t.jobTypeId),
    index('idx_template_job_types_tenant_jt').on(t.tenantId, t.jobTypeId),
    index('idx_template_job_types_tenant_tpl').on(t.tenantId, t.templateId),
  ],
);

export const templateItems = pgTable(
  'template_items',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id').notNull().references(() => tenants.id, { onDelete: 'cascade' }),
    templateId: uuid('template_id')
      .notNull()
      .references(() => checklistTemplates.id, { onDelete: 'cascade' }),
    itemKey: text('item_key').notNull(),
    sectionName: text('section_name'),
    sourceLanguage: text('source_language').notNull(),
    sourceText: text('source_text').notNull(),
    instructions: text('instructions'),
    prerequisites: text('prerequisites'),
    frequencyType: text('frequency_type').$type<FrequencyType>().notNull().default('every_visit'),
    cadenceInterval: integer('cadence_interval'),
    cadenceOffset: integer('cadence_offset'),
    calendarUnit: text('calendar_unit').$type<CalendarUnit>(),
    estimatedMinutes: integer('estimated_minutes').notNull().default(0),
    sortOrder: integer('sort_order').notNull().default(0),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('uq_template_items_tpl_key').on(t.templateId, t.itemKey),
    index('idx_template_items_tenant_tpl').on(t.tenantId, t.templateId),
  ],
);

export const siteItemOverrides = pgTable(
  'site_item_overrides',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id').notNull().references(() => tenants.id, { onDelete: 'cascade' }),
    siteId: uuid('site_id').notNull().references(() => sites.id, { onDelete: 'cascade' }),
    templateId: uuid('template_id')
      .notNull()
      .references(() => checklistTemplates.id, { onDelete: 'cascade' }),
    overrideType: text('override_type').$type<OverrideType>().notNull(),
    targetTemplateItemId: uuid('target_template_item_id').references(() => templateItems.id, {
      onDelete: 'cascade',
    }),
    targetRoomBlockItemId: uuid('target_room_block_item_id'),
    siteRoomId: uuid('site_room_id'),
    sectionName: text('section_name'),
    sourceLanguage: text('source_language'),
    sourceText: text('source_text'),
    instructions: text('instructions'),
    prerequisites: text('prerequisites'),
    frequencyType: text('frequency_type').$type<FrequencyType>(),
    calendarUnit: text('calendar_unit').$type<CalendarUnit>(),
    estimatedMinutes: integer('estimated_minutes'),
    sortOrder: integer('sort_order').notNull().default(0),
    cadenceInterval: integer('cadence_interval'),
    cadenceOffset: integer('cadence_offset'),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('idx_site_overrides_tenant_site_tpl').on(t.tenantId, t.siteId, t.templateId)],
);

export const jobs = pgTable(
  'jobs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id').notNull().references(() => tenants.id, { onDelete: 'cascade' }),
    siteId: uuid('site_id').notNull().references(() => sites.id, { onDelete: 'restrict' }),
    jobTypeId: uuid('job_type_id').notNull().references(() => jobTypes.id, { onDelete: 'restrict' }),
    templateId: uuid('template_id').references(() => checklistTemplates.id, { onDelete: 'set null' }),
    scheduledDate: text('scheduled_date').notNull(),
    scheduledStartTime: text('scheduled_start_time'),
    scheduledStartAt: timestamp('scheduled_start_at', { withTimezone: true }),
    status: text('status').$type<JobStatus>().notNull().default('scheduled'),
    requiresSignoff: boolean('requires_signoff').notNull().default(false),
    visitNumber: integer('visit_number').notNull().default(1),
    estimatedMinutes: integer('estimated_minutes').notNull().default(0),
    priceSnapshot: jsonb('price_snapshot').$type<JobPriceSnapshotDto>(),
    snapshotGeneratedAt: timestamp('snapshot_generated_at', { withTimezone: true }),
    startedAt: timestamp('started_at', { withTimezone: true }),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    signedOffByUserId: uuid('signed_off_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    signedOffAt: timestamp('signed_off_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('idx_jobs_tenant_date').on(t.tenantId, t.scheduledDate),
    index('idx_jobs_tenant_site').on(t.tenantId, t.siteId),
  ],
);

export const jobAssignments = pgTable(
  'job_assignments',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id').notNull().references(() => tenants.id, { onDelete: 'cascade' }),
    jobId: uuid('job_id').notNull().references(() => jobs.id, { onDelete: 'cascade' }),
    employeeUserId: uuid('employee_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    assignedAt: timestamp('assigned_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('uq_job_assignments_job_emp').on(t.tenantId, t.jobId, t.employeeUserId),
    index('idx_job_assignments_tenant_emp').on(t.tenantId, t.employeeUserId),
  ],
);

export const jobChecklistItems = pgTable(
  'job_checklist_items',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id').notNull().references(() => tenants.id, { onDelete: 'cascade' }),
    jobId: uuid('job_id').notNull().references(() => jobs.id, { onDelete: 'cascade' }),
    itemKey: text('item_key').notNull(),
    sectionName: text('section_name'),
    sourceLanguage: text('source_language').notNull(),
    sourceText: text('source_text').notNull(),
    siteRoomId: uuid('site_room_id'),
    roomLabel: text('room_label'),
    floor: integer('floor'),
    instructions: text('instructions'),
    prerequisites: text('prerequisites'),
    frequencyType: text('frequency_type').$type<FrequencyType>().notNull().default('every_visit'),
    estimatedMinutes: integer('estimated_minutes').notNull().default(0),
    origin: text('origin').$type<ChecklistItemOrigin>().notNull().default('base'),
    addonId: uuid('addon_id'),
    sortOrder: integer('sort_order').notNull().default(0),
    isCompleted: boolean('is_completed').notNull().default(false),
    completedByUserId: uuid('completed_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    version: integer('version').notNull().default(1),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('idx_job_items_tenant_job').on(t.tenantId, t.jobId)],
);

export const jobItemEvents = pgTable(
  'job_item_events',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id').notNull().references(() => tenants.id, { onDelete: 'cascade' }),
    jobId: uuid('job_id').notNull().references(() => jobs.id, { onDelete: 'cascade' }),
    jobChecklistItemId: uuid('job_checklist_item_id')
      .notNull()
      .references(() => jobChecklistItems.id, { onDelete: 'cascade' }),
    actorUserId: uuid('actor_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    action: text('action').$type<JobItemAction>().notNull(),
    occurredAt: timestamp('occurred_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('idx_job_item_events_tenant_job').on(t.tenantId, t.jobId)],
);

export const jobTimeEntries = pgTable(
  'job_time_entries',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id').notNull().references(() => tenants.id, { onDelete: 'cascade' }),
    jobId: uuid('job_id').notNull().references(() => jobs.id, { onDelete: 'cascade' }),
    employeeUserId: uuid('employee_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    startedAt: timestamp('started_at', { withTimezone: true }).notNull(),
    stoppedAt: timestamp('stopped_at', { withTimezone: true }),
    startMetadata: jsonb('start_metadata').$type<TimeClockMetadata>(),
    stopMetadata: jsonb('stop_metadata').$type<TimeClockMetadata>(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('idx_job_time_entries_tenant_job').on(t.tenantId, t.jobId)],
);

export const jobNotes = pgTable(
  'job_notes',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id').notNull().references(() => tenants.id, { onDelete: 'cascade' }),
    jobId: uuid('job_id').notNull().references(() => jobs.id, { onDelete: 'cascade' }),
    jobChecklistItemId: uuid('job_checklist_item_id').references(() => jobChecklistItems.id, {
      onDelete: 'set null',
    }),
    authorUserId: uuid('author_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    sourceLanguage: text('source_language').notNull(),
    originalText: text('original_text').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('idx_job_notes_tenant_job').on(t.tenantId, t.jobId)],
);

export const jobPhotos = pgTable(
  'job_photos',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id').notNull().references(() => tenants.id, { onDelete: 'cascade' }),
    jobId: uuid('job_id').notNull().references(() => jobs.id, { onDelete: 'cascade' }),
    jobChecklistItemId: uuid('job_checklist_item_id').references(() => jobChecklistItems.id, {
      onDelete: 'set null',
    }),
    uploadedByUserId: uuid('uploaded_by_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    storageKey: text('storage_key').notNull(),
    mimeType: text('mime_type').notNull().default('image/jpeg'),
    sizeBytes: integer('size_bytes').notNull(),
    sha256: text('sha256').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('idx_job_photos_tenant_job').on(t.tenantId, t.jobId)],
);
