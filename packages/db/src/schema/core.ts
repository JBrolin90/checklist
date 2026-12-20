import { sql } from 'drizzle-orm';
import {
  boolean,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import type { CustomerType, PricingMode, RoomCategory } from '@checklist/shared';

export type UserRole = 'employee' | 'customer' | 'ops_lead' | 'sys_admin';
export type CustomerStatus = 'active' | 'inactivity_warned' | 'inactive' | 'purged';

export const tenants = pgTable('tenants', {
  id: uuid('id').defaultRandom().primaryKey(),
  slug: text('slug').notNull().unique(),
  name: text('name').notNull(),
  defaultLanguage: text('default_language').notNull().default('en'),
  baselineOccupants: integer('baseline_occupants').notNull().default(2),
  extraMinutesPerOccupant: integer('extra_minutes_per_occupant').notNull().default(5),
  extraMinutesPerPet: integer('extra_minutes_per_pet').notNull().default(10),
  hemsSqlHost: text('hems_sql_host'),
  hemsSqlPort: integer('hems_sql_port'),
  hemsSqlDatabase: text('hems_sql_database'),
  hemsSqlUser: text('hems_sql_user'),
  hemsSqlPasswordEnc: text('hems_sql_password_enc'),
  hemsSqlTrustCert: boolean('hems_sql_trust_cert'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const jobTypes = pgTable(
  'job_types',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    parentJobTypeId: uuid('parent_job_type_id'),
    code: text('code').notNull(),
    name: text('name').notNull(),
    aliases: text('aliases').array().notNull().default(sql`'{}'::text[]`),
    description: text('description'),
    sourceLanguage: text('source_language').notNull().default('sv'),
    pricingMode: text('pricing_mode').$type<PricingMode>().notNull().default('hourly'),
    defaultHourlyRateOre: integer('default_hourly_rate_ore'),
    defaultPerSqmRateOre: integer('default_per_sqm_rate_ore'),
    defaultIsRutEligible: boolean('default_is_rut_eligible').notNull().default(true),
    vatRateBps: integer('vat_rate_bps').notNull().default(2500),
    category: text('category').$type<RoomCategory>(),
    isActive: boolean('is_active').notNull().default(true),
    externalSource: text('external_source'),
    externalId: text('external_id'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('uq_job_types_tenant_code').on(t.tenantId, t.code),
    uniqueIndex('uq_job_types_tenant_external').on(t.tenantId, t.externalSource, t.externalId),
  ],
);

export const customers = pgTable(
  'customers',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    givenName: text('given_name'),
    familyName: text('family_name'),
    email: text('email'),
    phone: text('phone'),
    defaultJobTypeId: uuid('default_job_type_id').references(() => jobTypes.id, {
      onDelete: 'set null',
    }),
    baseTemplateId: uuid('base_template_id'),
    customerType: text('customer_type').$type<CustomerType>(),
    isRutEligible: boolean('is_rut_eligible'),
    hourlyRateOverrideOre: integer('hourly_rate_override_ore'),
    perSqmRateOverrideOre: integer('per_sqm_rate_override_ore'),
    status: text('status').$type<CustomerStatus>().notNull().default('active'),
    defaultRequiresSignoff: boolean('default_requires_signoff').notNull().default(false),
    lastSessionAt: timestamp('last_session_at', { withTimezone: true }),
    inactivityWarnedAt: timestamp('inactivity_warned_at', { withTimezone: true }),
    inactivatedAt: timestamp('inactivated_at', { withTimezone: true }),
    purgeAfterAt: timestamp('purge_after_at', { withTimezone: true }),
    externalSource: text('external_source'),
    externalId: text('external_id'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('idx_customers_tenant_status').on(t.tenantId, t.status),
    index('idx_customers_default_job_type').on(t.tenantId, t.defaultJobTypeId),
    uniqueIndex('uq_customers_tenant_external').on(t.tenantId, t.externalSource, t.externalId),
  ],
);

export const sites = pgTable(
  'sites',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    customerId: uuid('customer_id').references(() => customers.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    address: text('address').notNull().default(''),
    defaultJobTypeId: uuid('default_job_type_id').references(() => jobTypes.id, {
      onDelete: 'set null',
    }),
    baseTemplateId: uuid('base_template_id'),
    requiresSignoffOverride: boolean('requires_signoff_override'),
    areaSqm: integer('area_sqm'),
    defaultVisitFrequency: text('default_visit_frequency'),
    isRutEligible: boolean('is_rut_eligible'),
    hourlyRateOverrideOre: integer('hourly_rate_override_ore'),
    perSqmRateOverrideOre: integer('per_sqm_rate_override_ore'),
    travelFeeOre: integer('travel_fee_ore').notNull().default(0),
    materialFeeOre: integer('material_fee_ore').notNull().default(0),
    firstVisitExtraMinutes: integer('first_visit_extra_minutes').notNull().default(0),
    occupantCount: integer('occupant_count'),
    petCount: integer('pet_count').notNull().default(0),
    dwellingType: text('dwelling_type').$type<'apartment' | 'townhouse' | 'villa' | 'cabin' | 'guest_house'>(),
    completedVisitCount: integer('completed_visit_count').notNull().default(0),
    isActive: boolean('is_active').notNull().default(true),
    externalSource: text('external_source'),
    externalId: text('external_id'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('idx_sites_tenant_customer').on(t.tenantId, t.customerId),
    uniqueIndex('uq_sites_tenant_external').on(t.tenantId, t.externalSource, t.externalId),
  ],
);

export const users = pgTable(
  'users',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    username: text('username').notNull(),
    displayName: text('display_name').notNull(),
    givenName: text('given_name'),
    familyName: text('family_name'),
    role: text('role').$type<UserRole>().notNull(),
    roles: text('roles')
      .array()
      .$type<UserRole[]>()
      .notNull()
      .default(sql`ARRAY['employee']::text[]`),
    email: text('email'),
    phone: text('phone'),
    preferredLanguage: text('preferred_language'),
    passwordHash: text('password_hash'),
    customerId: uuid('customer_id').references(() => customers.id, { onDelete: 'set null' }),
    employeeId: uuid('employee_id'),
    isActive: boolean('is_active').notNull().default(true),
    activatedAt: timestamp('activated_at', { withTimezone: true }),
    externalSource: text('external_source'),
    externalId: text('external_id'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('uq_users_tenant_username').on(t.tenantId, t.username),
    uniqueIndex('uq_users_tenant_external').on(t.tenantId, t.externalSource, t.externalId),
    index('idx_users_tenant_role').on(t.tenantId, t.role),
  ],
);

export const userActivationOtps = pgTable(
  'user_activation_otps',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    otpHash: text('otp_hash').notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    usedAt: timestamp('used_at', { withTimezone: true }),
    createdByUserId: uuid('created_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('idx_user_otps_tenant_user').on(t.tenantId, t.userId)],
);

export const userSessions = pgTable(
  'user_sessions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    refreshTokenHash: text('refresh_token_hash').notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    userAgent: text('user_agent'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('idx_user_sessions_tenant_user').on(t.tenantId, t.userId),
    index('idx_user_sessions_token_hash').on(t.refreshTokenHash),
  ],
);
