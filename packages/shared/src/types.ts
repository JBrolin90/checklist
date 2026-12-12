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

export const JOB_STATUSES = [
  'scheduled',
  'in_progress',
  'awaiting_signoff',
  'completed',
  'cancelled',
] as const;
export type JobStatus = (typeof JOB_STATUSES)[number];

export const OVERRIDE_TYPES = ['add', 'subtract'] as const;
export type OverrideType = (typeof OVERRIDE_TYPES)[number];

export const ITEM_EVENT_ACTIONS = ['completed', 'uncompleted'] as const;
export type ItemEventAction = (typeof ITEM_EVENT_ACTIONS)[number];

export const TRANSLATION_CONTEXTS = [
  'checklist_item',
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
  createdAt: string;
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
  defaultJobTypeId: string | null;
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
  customerId: string;
  name: string;
  address: string | null;
  defaultJobTypeId: string | null;
  requiresSignoffOverride: boolean | null;
  isActive: boolean;
  createdAt: string;
}

export interface JobTypeDto {
  id: string;
  tenantId: string;
  code: string;
  name: string;
  sourceLanguage: SupportedLocale;
  translatedName?: string;
  translated?: boolean;
  description: string | null;
  isActive: boolean;
  externalSource: string | null;
  externalId: string | null;
}

export interface TemplateImportItemDto {
  itemKey: string;
  sourceLanguage: SupportedLocale;
  sourceText: string;
  sortOrder: number;
}

export interface TemplateImportPayloadDto {
  version: 1;
  jobTypeCode?: string;
  jobTypeId?: string;
  templateName: string;
  defaultSourceLanguage: SupportedLocale;
  items: TemplateImportItemDto[];
}

export interface TemplateItemDto {
  id: string;
  templateId: string;
  itemKey: string;
  sourceLanguage: SupportedLocale;
  sourceText: string;
  sortOrder: number;
  isActive: boolean;
}

export interface ChecklistTemplateDto {
  id: string;
  tenantId: string;
  jobTypeId: string;
  name: string;
  version: number;
  isActive: boolean;
  items?: TemplateItemDto[];
}

export interface SiteItemOverrideDto {
  id: string;
  tenantId: string;
  siteId: string;
  templateId: string;
  overrideType: OverrideType;
  targetTemplateItemId: string | null;
  sourceLanguage: SupportedLocale | null;
  sourceText: string | null;
  sortOrder: number | null;
  cadenceInterval: number | null;
  cadenceOffset: number | null;
  isActive: boolean;
}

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
  sourceLanguage: SupportedLocale;
  sourceText: string;
  translatedText?: string;
  translated?: boolean;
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
  scheduledDate: string;
  status: JobStatus;
  requiresSignoff: boolean;
  signedOffByUserId: string | null;
  signedOffAt: string | null;
  startedAt: string | null;
  completedAt: string | null;
  assignments?: JobAssignmentDto[];
  items?: JobChecklistItemDto[];
  notes?: JobNoteDto[];
  photos?: JobPhotoDto[];
  timeEntries?: TimeEntryDto[];
  serverTimestamp?: string;
}

export type JobSseEvent =
  | { type: 'item_toggled'; jobId: string; item: JobChecklistItemDto; actorUserId: string; occurredAt: string }
  | { type: 'note_added'; jobId: string; note: JobNoteDto; occurredAt: string }
  | { type: 'photo_added'; jobId: string; photo: JobPhotoDto; occurredAt: string }
  | { type: 'time_entry_updated'; jobId: string; timeEntry: TimeEntryDto; occurredAt: string }
  | { type: 'job_status_changed'; jobId: string; status: JobStatus; occurredAt: string }
  | { type: 'heartbeat'; serverTimestamp: string };
