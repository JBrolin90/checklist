import {
  boolean,
  index,
  integer,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import type {
  AddonPricingMode,
  CalendarUnit,
  FrequencyType,
  JobAddonStatus,
  RoomCategory,
} from '@checklist/shared';
import { sites, tenants, users } from './core.js';
import { checklistTemplates, jobs } from './checklist.js';

export const roomBlocks = pgTable(
  'room_blocks',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id').notNull().references(() => tenants.id, { onDelete: 'cascade' }),
    parentRoomBlockId: uuid('parent_room_block_id'),
    code: text('code').notNull(),
    name: text('name').notNull(),
    sourceLanguage: text('source_language').notNull().default('sv'),
    category: text('category').$type<RoomCategory>().notNull().default('residential'),
    description: text('description'),
    instructions: text('instructions'),
    prerequisites: text('prerequisites'),
    baseMinutes: integer('base_minutes').notNull().default(0),
    sortOrder: integer('sort_order').notNull().default(0),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('uq_room_blocks_tenant_code').on(t.tenantId, t.code),
    index('idx_room_blocks_tenant').on(t.tenantId),
  ],
);

export const roomBlockItems = pgTable(
  'room_block_items',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id').notNull().references(() => tenants.id, { onDelete: 'cascade' }),
    roomBlockId: uuid('room_block_id').notNull().references(() => roomBlocks.id, { onDelete: 'cascade' }),
    itemKey: text('item_key').notNull(),
    sourceLanguage: text('source_language').notNull().default('sv'),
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
    uniqueIndex('uq_room_block_items_block_key').on(t.roomBlockId, t.itemKey),
    index('idx_room_block_items_tenant_block').on(t.tenantId, t.roomBlockId),
  ],
);

export const checklistAddons = pgTable(
  'checklist_addons',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id').notNull().references(() => tenants.id, { onDelete: 'cascade' }),
    code: text('code').notNull(),
    name: text('name').notNull(),
    sourceLanguage: text('source_language').notNull().default('sv'),
    description: text('description'),
    instructions: text('instructions'),
    prerequisites: text('prerequisites'),
    estimatedMinutes: integer('estimated_minutes').notNull().default(30),
    pricingMode: text('pricing_mode').$type<AddonPricingMode>().notNull().default('fixed'),
    defaultPriceOre: integer('default_price_ore').notNull().default(0),
    unitLabel: text('unit_label'),
    isRutEligible: boolean('is_rut_eligible').notNull().default(true),
    customerBookable: boolean('customer_bookable').notNull().default(true),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('uq_addons_tenant_code').on(t.tenantId, t.code),
    index('idx_addons_tenant').on(t.tenantId),
  ],
);

export const addonItems = pgTable(
  'addon_items',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id').notNull().references(() => tenants.id, { onDelete: 'cascade' }),
    addonId: uuid('addon_id').notNull().references(() => checklistAddons.id, { onDelete: 'cascade' }),
    itemKey: text('item_key').notNull(),
    sourceLanguage: text('source_language').notNull().default('sv'),
    sourceText: text('source_text').notNull(),
    instructions: text('instructions'),
    estimatedMinutes: integer('estimated_minutes').notNull().default(0),
    sortOrder: integer('sort_order').notNull().default(0),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('uq_addon_items_addon_key').on(t.addonId, t.itemKey)],
);

export const templateBlocks = pgTable(
  'template_blocks',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id').notNull().references(() => tenants.id, { onDelete: 'cascade' }),
    templateId: uuid('template_id')
      .notNull()
      .references(() => checklistTemplates.id, { onDelete: 'cascade' }),
    roomBlockId: uuid('room_block_id').notNull().references(() => roomBlocks.id, { onDelete: 'cascade' }),
    defaultQuantity: integer('default_quantity').notNull().default(1),
    sortOrder: integer('sort_order').notNull().default(0),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('uq_template_blocks_tpl_block').on(t.templateId, t.roomBlockId),
    index('idx_template_blocks_tenant_tpl').on(t.tenantId, t.templateId),
  ],
);

export const siteRooms = pgTable(
  'site_rooms',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id').notNull().references(() => tenants.id, { onDelete: 'cascade' }),
    siteId: uuid('site_id').notNull().references(() => sites.id, { onDelete: 'cascade' }),
    roomBlockId: uuid('room_block_id').notNull().references(() => roomBlocks.id, { onDelete: 'cascade' }),
    label: text('label').notNull(),
    sourceLanguage: text('source_language').notNull().default('sv'),
    quantityIndex: integer('quantity_index').notNull().default(1),
    floor: integer('floor').notNull().default(0),
    areaSqm: integer('area_sqm'),
    extraMinutes: integer('extra_minutes').notNull().default(0),
    instructions: text('instructions'),
    sortOrder: integer('sort_order').notNull().default(0),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('idx_site_rooms_tenant_site').on(t.tenantId, t.siteId)],
);

export const siteAddonConfigs = pgTable(
  'site_addon_configs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id').notNull().references(() => tenants.id, { onDelete: 'cascade' }),
    siteId: uuid('site_id').notNull().references(() => sites.id, { onDelete: 'cascade' }),
    addonId: uuid('addon_id').notNull().references(() => checklistAddons.id, { onDelete: 'cascade' }),
    isRecurring: boolean('is_recurring').notNull().default(false),
    cadenceInterval: integer('cadence_interval'),
    cadenceOffset: integer('cadence_offset'),
    quantity: integer('quantity').notNull().default(1),
    customPriceOre: integer('custom_price_ore'),
    customMinutes: integer('custom_minutes'),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('uq_site_addon_configs_site_addon').on(t.siteId, t.addonId)],
);

export const jobAddons = pgTable(
  'job_addons',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id').notNull().references(() => tenants.id, { onDelete: 'cascade' }),
    jobId: uuid('job_id').notNull().references(() => jobs.id, { onDelete: 'cascade' }),
    addonId: uuid('addon_id').notNull().references(() => checklistAddons.id, { onDelete: 'restrict' }),
    quantity: integer('quantity').notNull().default(1),
    status: text('status').$type<JobAddonStatus>().notNull().default('included'),
    appliedPriceOre: integer('applied_price_ore'),
    appliedMinutes: integer('applied_minutes'),
    requestedByUserId: uuid('requested_by_user_id').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('idx_job_addons_tenant_job').on(t.tenantId, t.jobId)],
);

export const addonRoomBlocks = pgTable(
  'addon_room_blocks',
  {
    tenantId: uuid('tenant_id').notNull().references(() => tenants.id, { onDelete: 'cascade' }),
    addonId: uuid('addon_id').notNull().references(() => checklistAddons.id, { onDelete: 'cascade' }),
    roomBlockId: uuid('room_block_id').notNull().references(() => roomBlocks.id, { onDelete: 'cascade' }),
  },
  (t) => [
    primaryKey({ columns: [t.addonId, t.roomBlockId] }),
    index('idx_addon_room_blocks_tenant_addon').on(t.tenantId, t.addonId),
  ],
);

export const siteItemCompletions = pgTable(
  'site_item_completions',
  {
    tenantId: uuid('tenant_id').notNull().references(() => tenants.id, { onDelete: 'cascade' }),
    siteId: uuid('site_id').notNull().references(() => sites.id, { onDelete: 'cascade' }),
    itemKey: text('item_key').notNull(),
    lastCompletedAt: timestamp('last_completed_at', { withTimezone: true }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.tenantId, t.siteId, t.itemKey] })],
);
