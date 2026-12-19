import type {
  ChecklistItemOrigin,
  FrequencyType,
  JobAddonDto,
  JobPriceSnapshotDto,
  PricingMode,
} from './types-structured.js';

export const USER_ROLES = ['employee', 'customer', 'ops_lead', 'sys_admin'] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const SUPPORTED_LOCALES = ['en', 'sv', 'es'] as const;
export type SupportedLocale = (typeof SUPPORTED_LOCALES)[number];

export const CUSTOMER_STATUSES = [
  'active',
  'inactivity_warned',
  'inactive',
  'purged',
] as const;
export type CustomerStatus = (typeof CUSTOMER_STATUSES)[number];

export const CUSTOMER_TYPES = ['private', 'company'] as const;
export type CustomerType = (typeof CUSTOMER_TYPES)[number];

export const JOB_STATUSES = [
  'scheduled',
  'in_progress',
  'awaiting_signoff',
  'completed',
  'cancelled',
] as const;
export type JobStatus = (typeof JOB_STATUSES)[number];

export const OVERRIDE_TYPES = ['add', 'subtract', 'modify'] as const;
export type OverrideType = (typeof OVERRIDE_TYPES)[number];

export const ITEM_EVENT_ACTIONS = ['completed', 'uncompleted'] as const;
export type ItemEventAction = (typeof ITEM_EVENT_ACTIONS)[number];

export const TRANSLATION_CONTEXTS = [
  'checklist_item',
  'checklist_section',
  'checklist_instruction',
  'checklist_prerequisite',
  'addon_name',
  'employee_note',
  'ui_string',
  'job_type',
] as const;
export type TranslationContext = (typeof TRANSLATION_CONTEXTS)[number];

export const CLOCK_EVENT_SOURCES = [
  'manual_mobile',
  'manual_web',
  'gps_geofence',
] as const;
export type ClockEventSource = (typeof CLOCK_EVENT_SOURCES)[number];

export interface ClockEventLocation {
  latitude: number;
  longitude: number;
  accuracyMeters?: number;
}

export interface ClockEventMetadata {
  source: ClockEventSource;
  location?: ClockEventLocation;
}

export interface TenantDto {
  id: string;
  slug: string;
  name: string;
  isActive: boolean;
  baselineOccupants?: number;
  extraMinutesPerOccupant?: number;
  extraMinutesPerPet?: number;
  createdAt: string;
}

export interface TenantDurationSettingsDto {
  baselineOccupants: number;
  extraMinutesPerOccupant: number;
  extraMinutesPerPet: number;
}

export interface UserDto {
  id: string;
  tenantId: string;
  username: string;
  displayName: string;
  givenName: string | null;
  familyName: string | null;
  role: UserRole;
  roles: UserRole[];
  customerId: string | null;
  employeeId?: string | null;
  preferredLanguage: SupportedLocale | null;
  email: string | null;
  phone: string | null;
  isActive: boolean;
  activatedAt: string | null;
  createdAt: string;
}

export interface CustomerDto {
  id: string;
  tenantId: string;
  name: string;
  givenName: string | null;
  familyName: string | null;
  email?: string | null;
  phone?: string | null;
  defaultJobTypeId: string | null;
  baseTemplateId: string | null;
  customerType?: CustomerType | null;
  isRutEligible?: boolean | null;
  hourlyRateOverrideOre?: number | null;
  perSqmRateOverrideOre?: number | null;
  status: CustomerStatus;
  defaultRequiresSignoff: boolean;
  lastSessionAt: string | null;
  inactivityWarnedAt: string | null;
  inactivatedAt: string | null;
  purgeAfterAt: string | null;
  externalSource: string | null;
  externalId: string | null;
  createdAt: string;
}

export interface SiteDto {
  id: string;
  tenantId: string;
  customerId: string | null;
  name: string;
  address: string | null;
  defaultJobTypeId: string | null;
  baseTemplateId: string | null;
  requiresSignoffOverride: boolean | null;
  areaSqm?: number | null;
  defaultVisitFrequency?: string | null;
  isRutEligible?: boolean | null;
  hourlyRateOverrideOre?: number | null;
  perSqmRateOverrideOre?: number | null;
  travelFeeOre?: number;
  materialFeeOre?: number;
  firstVisitExtraMinutes?: number;
  occupantCount?: number | null;
  petCount?: number;
  dwellingType?: 'apartment' | 'townhouse' | 'villa' | 'cabin' | 'guest_house' | null;
  completedVisitCount?: number;
  isActive: boolean;
  createdAt: string;
}

export interface JobTypeDto {
  id: string;
  tenantId: string;
  parentJobTypeId?: string | null;
  code: string;
  name: string;
  aliases?: string[];
  sourceLanguage: SupportedLocale;
  translatedName?: string;
  translated?: boolean;
  description: string | null;
  translatedDescription?: string | null;
  pricingMode?: PricingMode;
  defaultHourlyRateOre?: number | null;
  defaultPerSqmRateOre?: number | null;
  defaultIsRutEligible?: boolean;
  vatRateBps?: number;
  category?: 'residential' | 'commercial' | 'property' | null;
  linkedTemplateCount?: number;
  isActive: boolean;
  externalSource: string | null;
  externalId: string | null;
}

export * from './types-templates.js';
export * from './types-structured.js';
export * from './types-library.js';

export interface JobAssignmentDto {
  jobId: string;
  employeeUserId: string;
  employeeDisplayName?: string;
  assignedAt: string;
}

export interface JobChecklistItemDto {
  id: string;
  jobId: string;
  itemKey: string;
  sectionName: string | null;
  sourceLanguage: SupportedLocale;
  sourceText: string;
  translatedText?: string;
  translated?: boolean;
  translatedSectionName?: string | null;
  sectionTranslated?: boolean;
  siteRoomId?: string | null;
  roomLabel?: string | null;
  floor?: number | null;
  instructions?: string | null;
  translatedInstructions?: string | null;
  prerequisites?: string | null;
  translatedPrerequisites?: string | null;
  frequencyType?: FrequencyType;
  estimatedMinutes?: number;
  origin?: ChecklistItemOrigin;
  addonId?: string | null;
  isCompleted: boolean;
  completedByUserId: string | null;
  completedAt: string | null;
  sortOrder: number;
  version: number;
}

export interface JobNoteDto {
  id: string;
  jobId: string;
  jobChecklistItemId: string | null;
  authorUserId: string;
  authorDisplayName?: string;
  sourceLanguage: SupportedLocale;
  originalText: string;
  translatedText?: string;
  translated?: boolean;
  createdAt: string;
}

export interface JobPhotoDto {
  id: string;
  jobId: string;
  jobChecklistItemId: string | null;
  uploadedByUserId: string;
  mimeType: 'image/jpeg';
  sizeBytes: number;
  sha256: string;
  url?: string;
  createdAt: string;
}

export interface TimeEntryDto {
  id: string;
  tenantId: string;
  jobId: string;
  employeeUserId: string;
  startedAt: string;
  stoppedAt: string | null;
  startMetadata: ClockEventMetadata;
  stopMetadata: ClockEventMetadata | null;
}

export interface JobDto {
  id: string;
  tenantId: string;
  siteId: string;
  customerId: string;
  jobTypeId: string;
  templateId: string | null;
  scheduledDate: string;
  scheduledStartTime?: string | null;
  status: JobStatus;
  requiresSignoff: boolean;
  signedOffByUserId: string | null;
  signedOffAt: string | null;
  startedAt: string | null;
  completedAt: string | null;
  visitNumber?: number;
  estimatedMinutes?: number;
  priceSnapshot?: JobPriceSnapshotDto | null;
  addons?: JobAddonDto[];
  assignments?: JobAssignmentDto[];
  items?: JobChecklistItemDto[];
  notes?: JobNoteDto[];
  photos?: JobPhotoDto[];
  timeEntries?: TimeEntryDto[];
  serverTimestamp?: string;
}

export interface SiteDispatchHintDto {
  siteId: string;
  lastEmployeeUserIds: string[];
  lastEmployeeRecordId: string | null;
  lastEmployeeName: string | null;
  lastJobDate: string | null;
}

export type JobSseEvent =
  | { type: 'item_toggled'; jobId: string; item: JobChecklistItemDto; actorUserId: string; occurredAt: string }
  | { type: 'note_added'; jobId: string; note: JobNoteDto; occurredAt: string }
  | { type: 'photo_added'; jobId: string; photo: JobPhotoDto; occurredAt: string }
  | { type: 'time_entry_updated'; jobId: string; timeEntry: TimeEntryDto; occurredAt: string }
  | { type: 'job_status_changed'; jobId: string; status: JobStatus; occurredAt: string }
  | { type: 'heartbeat'; serverTimestamp: string };
