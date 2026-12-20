export interface HemsSqlConfig {
  host: string;
  port: number;
  database: string;
  user: string;
  password: string;
  trustServerCertificate: boolean;
  requestTimeoutMs?: number;
}

export interface SyncOptions {
  dryRun?: boolean;
  /** Customers/employees with a HEMS_Econ schedule within this many days of the latest dataset date are marked active. */
  activeWindowDays?: number;
}

export interface SyncFieldDiff {
  field: string;
  from: string | null;
  to: string | null;
}

export interface SyncChangeItem {
  externalId: string;
  name: string;
  action: 'create' | 'update';
  fields?: SyncFieldDiff[];
}

export interface SyncGroupChanges {
  created: SyncChangeItem[];
  updated: SyncChangeItem[];
  unchangedCount: number;
}

export interface SyncChangesReport {
  jobTypes: SyncGroupChanges;
  customers: SyncGroupChanges;
  sites: SyncGroupChanges;
  employees: SyncGroupChanges;
}

export interface SyncSummary {
  source: 'hems_econ';
  dryRun: boolean;
  activeWindowDays: number;
  latestScheduleDate: string | null;
  jobTypes: { total: number; upserted: number };
  customers: {
    total: number;
    active: number;
    inactive: number;
    upserted: number;
    classifiedPrivate?: number;
    classifiedCompany?: number;
    unclassified?: number;
  };
  sites: { total: number; upserted: number };
  employees: {
    total: number;
    active: number;
    inactive: number;
    upserted: number;
    customerLinksUpserted?: number;
  };
  changes?: SyncChangesReport;
}

export interface MasterDataSyncProvider {
  sync(tenantId: string, options?: SyncOptions): Promise<SyncSummary>;
}

export interface HemsJobRow {
  ID: number;
  JobName: string | null;
  RUT: boolean | null;
  ROT: boolean | null;
}

export interface HemsCustomerRow {
  ID: number;
  FirstName: string | null;
  LastName: string | null;
  PopularName: string | null;
  Street: string | null;
  StreetNumber: string | null;
  AptNr: string | null;
  Zip: string | null;
  City: string | null;
  email: string | null;
  phone: string | null;
  PlanLabel: string | null;
  LatestWorkDate: Date | null;
  CustomerRut?: boolean | number | null;
  TotalBookings?: number | null;
  HasRutOrRotBooking?: boolean | number | null;
}

export interface HemsEmployeeRow {
  ID: number;
  FirstName: string | null;
  LastName: string | null;
  PopularName: string | null;
  Mail: string | null;
  LatestWorkDate: Date | null;
  HoursLast30d?: number | null;
}

export interface HemsEmployeeCustomerRow {
  EmpID: number;
  CustomerID: number;
  LatestWorkDate: Date | null;
  VisitCount: number;
  HoursLast30d: number;
}

export interface HemsDataset {
  jobs: HemsJobRow[];
  customers: HemsCustomerRow[];
  employees: HemsEmployeeRow[];
  employeeCustomers?: HemsEmployeeCustomerRow[];
  latestScheduleDate: Date | null;
}

export interface HemsDataReader {
  readDataset(): Promise<HemsDataset>;
}
