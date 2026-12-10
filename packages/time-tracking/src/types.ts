export type ClockEventSource = 'manual_mobile' | 'manual_web' | 'gps_geofence';

export interface GeoLocation {
  latitude: number;
  longitude: number;
  accuracyMeters?: number;
}

export interface ClockEventMetadata {
  source: ClockEventSource;
  location?: GeoLocation;
  note?: string;
}

export interface TimeEntry {
  id: string;
  tenantId: string;
  jobId: string;
  employeeUserId: string;
  startedAt: string;
  stoppedAt: string | null;
  startMeta: ClockEventMetadata;
  stopMeta: ClockEventMetadata | null;
}

export interface TimeEntryStore {
  findActive(tenantId: string, jobId: string, employeeUserId: string): Promise<TimeEntry | null>;
  create(entry: TimeEntry): Promise<TimeEntry>;
  update(entry: TimeEntry): Promise<TimeEntry>;
  listByJob(tenantId: string, jobId: string): Promise<TimeEntry[]>;
}

export interface TimeTrackingProvider {
  startSession(
    tenantId: string,
    jobId: string,
    employeeUserId: string,
    meta: ClockEventMetadata,
  ): Promise<TimeEntry>;
  stopSession(
    tenantId: string,
    jobId: string,
    employeeUserId: string,
    meta: ClockEventMetadata,
  ): Promise<TimeEntry>;
  listEntries(tenantId: string, jobId: string): Promise<TimeEntry[]>;
}
