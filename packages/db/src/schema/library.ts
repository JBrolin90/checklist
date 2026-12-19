import {
  boolean,
  index,
  integer,
  numeric,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import type {
  AddonPricingMode,
  CalendarUnit,
  FrequencyType,
  ScheduleKind,
  ScheduleSource,
} from '@checklist/shared';
import { customers, jobTypes, sites, tenants } from './core.js';
import { roomBlocks, siteRooms } from './catalog.js';

export const employees = pgTable(
  'employees',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id').notNull().references(() => tenants.id, { onDelete: 'cascade' }),
    displayName: text('display_name').notNull(),
    givenName: text('given_name'),
    familyName: text('family_name'),
    email: text('email'),
    phone: text('phone'),
    isActive: boolean('is_active').notNull().default(true),
    lastSessionAt: timestamp('last_session_at', { withTimezone: true }),
    lastJobDate: timestamp('last_job_date', { withTimezone: true }),
    hoursPerMonth: numeric('hours_per_month', { precision: 7, scale: 2 }).notNull().default('0'),
    externalSource: text('external_source'),
    externalId: text('external_id'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('uq_employees_tenant_external').on(t.tenantId, t.externalSource, t.externalId),
    index('idx_employees_tenant_active').on(t.tenantId, t.isActive),
  ],
);

export const catalogItems = pgTable(
  'catalog_items',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id').notNull().references(() => tenants.id, { onDelete: 'cascade' }),
    code: text('code').notNull(),
    sourceLanguage: text('source_language').notNull().default('sv'),
    sourceText: text('source_text').notNull(),
    instructions: text('instructions'),
    prerequisites: text('prerequisites'),
    frequencyType: text('frequency_type').$type<FrequencyType>().notNull().default('every_visit'),
    cadenceInterval: integer('cadence_interval'),
    cadenceOffset: integer('cadence_offset'),
    calendarUnit: text('calendar_unit').$type<CalendarUnit>(),
    estimatedMinutes: integer('estimated_minutes').notNull().default(10),
    pricingMode: text('pricing_mode').$type<AddonPricingMode>().notNull().default('hourly'),
    defaultPriceOre: integer('default_price_ore').notNull().default(0),
    unitLabel: text('unit_label'),
    isRutEligible: boolean('is_rut_eligible').notNull().default(true),
    customerBookable: boolean('customer_bookable').notNull().default(true),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('uq_catalog_items_tenant_code').on(t.tenantId, t.code),
    index('idx_catalog_items_tenant_active').on(t.tenantId, t.isActive),
  ],
);

export const catalogItemRoomBlocks = pgTable(
  'catalog_item_room_blocks',
  {
    tenantId: uuid('tenant_id').notNull().references(() => tenants.id, { onDelete: 'cascade' }),
    itemId: uuid('item_id').notNull().references(() => catalogItems.id, { onDelete: 'cascade' }),
    roomBlockId: uuid('room_block_id').notNull().references(() => roomBlocks.id, { onDelete: 'cascade' }),
  },
  (t) => [primaryKey({ columns: [t.itemId, t.roomBlockId] })],
);

export const roomBlockItemLinks = pgTable(
  'room_block_item_links',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id').notNull().references(() => tenants.id, { onDelete: 'cascade' }),
    roomBlockId: uuid('room_block_id').notNull().references(() => roomBlocks.id, { onDelete: 'cascade' }),
    itemId: uuid('item_id').notNull().references(() => catalogItems.id, { onDelete: 'cascade' }),
    sortOrder: integer('sort_order').notNull().default(0),
    overrideEstimatedMinutes: integer('override_estimated_minutes'),
    overrideFrequencyType: text('override_frequency_type').$type<FrequencyType>(),
    overrideCadenceInterval: integer('override_cadence_interval'),
    overrideCadenceOffset: integer('override_cadence_offset'),
    overrideCalendarUnit: text('override_calendar_unit').$type<CalendarUnit>(),
    overrideInstructions: text('override_instructions'),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('uq_room_block_item_links_pair').on(t.roomBlockId, t.itemId),
    index('idx_room_block_item_links_tenant_block').on(t.tenantId, t.roomBlockId),
  ],
);

export const employeeCustomerLinks = pgTable(
  'employee_customer_links',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id').notNull().references(() => tenants.id, { onDelete: 'cascade' }),
    employeeId: uuid('employee_id').notNull().references(() => employees.id, { onDelete: 'cascade' }),
    customerId: uuid('customer_id').notNull().references(() => customers.id, { onDelete: 'cascade' }),
    lastJobDate: timestamp('last_job_date', { withTimezone: true }),
    visitCount: integer('visit_count').notNull().default(0),
    hoursLast30d: numeric('hours_last_30d', { precision: 7, scale: 2 }).notNull().default('0'),
    externalSource: text('external_source'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('uq_emp_cust_links_pair').on(t.tenantId, t.employeeId, t.customerId),
    index('idx_emp_cust_links_employee').on(t.tenantId, t.employeeId),
    index('idx_emp_cust_links_customer').on(t.tenantId, t.customerId),
  ],
);

export const siteSchedules = pgTable(
  'site_schedules',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id').notNull().references(() => tenants.id, { onDelete: 'cascade' }),
    siteId: uuid('site_id').notNull().references(() => sites.id, { onDelete: 'cascade' }),
    jobTypeId: uuid('job_type_id').references(() => jobTypes.id, { onDelete: 'set null' }),
    scheduleKind: text('schedule_kind').$type<ScheduleKind>().notNull(),
    intervalValue: integer('interval_value').notNull().default(1),
    visitsPerCycle: integer('visits_per_cycle'),
    weekdays: smallint('weekdays').array().notNull().default([]),
    weekOfMonth: smallint('week_of_month'),
    dayOfMonth: smallint('day_of_month'),
    anchorDate: text('anchor_date'),
    defaultStartTime: text('default_start_time'),
    defaultDurationMinutes: integer('default_duration_minutes'),
    defaultEmployeeId: uuid('default_employee_id').references(() => employees.id, {
      onDelete: 'set null',
    }),
    label: text('label'),
    source: text('source').$type<ScheduleSource>().notNull().default('manual'),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('idx_site_schedules_tenant_site').on(t.tenantId, t.siteId),
    index('idx_site_schedules_employee').on(t.tenantId, t.defaultEmployeeId),
  ],
);

export const siteRoomItemOverrides = pgTable(
  'site_room_item_overrides',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id').notNull().references(() => tenants.id, { onDelete: 'cascade' }),
    siteRoomId: uuid('site_room_id')
      .notNull()
      .references(() => siteRooms.id, { onDelete: 'cascade' }),
    itemId: uuid('item_id').notNull().references(() => catalogItems.id, { onDelete: 'cascade' }),
    action: text('action').$type<'exclude' | 'add' | 'modify'>().notNull(),
    overrideEstimatedMinutes: integer('override_estimated_minutes'),
    overrideFrequencyType: text('override_frequency_type').$type<FrequencyType>(),
    overrideCadenceInterval: integer('override_cadence_interval'),
    overrideInstructions: text('override_instructions'),
    sortOrder: integer('sort_order').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('uq_site_room_item_overrides_pair').on(t.tenantId, t.siteRoomId, t.itemId),
    index('idx_site_room_item_overrides_room').on(t.tenantId, t.siteRoomId),
  ],
);
