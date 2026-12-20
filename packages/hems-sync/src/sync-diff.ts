import { and, eq } from 'drizzle-orm';
import { customers, employees, jobTypes, sites, type ChecklistDb } from '@checklist/db';
import {
  HEMS_SOURCE_NAME,
  type MappedCustomerAndSite,
  type MappedEmployee,
  type MappedJobType,
} from './mappers.js';
import type {
  SyncChangeItem,
  SyncChangesReport,
  SyncFieldDiff,
  SyncGroupChanges,
} from './types.js';

export interface ExistingJobTypeRow {
  externalId: string;
  name: string;
  description: string | null;
}

export interface ExistingCustomerRow {
  externalId: string;
  name: string;
  givenName: string | null;
  familyName: string | null;
  email: string | null;
  phone: string | null;
  customerType: string | null;
  status: string;
  lastSessionAt: Date | null;
}

export interface ExistingSiteRow {
  externalId: string;
  name: string;
  address: string;
}

export interface ExistingEmployeeRow {
  externalId: string;
  displayName: string;
  givenName: string | null;
  familyName: string | null;
  email: string | null;
  isActive: boolean;
  lastJobDate: Date | null;
  hoursPerMonth: number;
}

export interface ExistingSyncSnapshot {
  jobTypes: Map<string, ExistingJobTypeRow>;
  customers: Map<string, ExistingCustomerRow>;
  sites: Map<string, ExistingSiteRow>;
  employees: Map<string, ExistingEmployeeRow>;
}

export function createEmptyChangesReport(): SyncChangesReport {
  return {
    jobTypes: { created: [], updated: [], unchangedCount: 0 },
    customers: { created: [], updated: [], unchangedCount: 0 },
    sites: { created: [], updated: [], unchangedCount: 0 },
    employees: { created: [], updated: [], unchangedCount: 0 },
  };
}

export function recordGroupDiff(group: SyncGroupChanges, diff: SyncChangeItem | null): void {
  if (!diff) {
    group.unchangedCount += 1;
    return;
  }
  if (diff.action === 'create') group.created.push(diff);
  else group.updated.push(diff);
}

function norm(val: string | null | undefined): string | null {
  const trimmed = val?.trim();
  return trimmed ? trimmed : null;
}

function fmtDate(val: Date | null | undefined): string | null {
  if (!val || !Number.isFinite(val.getTime())) return null;
  return val.toISOString().slice(0, 10);
}

function pushIfChanged(fields: SyncFieldDiff[], field: string, from: string | null, to: string | null): void {
  if (from !== to) fields.push({ field, from, to });
}

export function diffJobType(
  existing: ExistingJobTypeRow | undefined,
  mapped: MappedJobType,
): SyncChangeItem | null {
  if (!existing) return { externalId: mapped.externalId, name: mapped.name, action: 'create' };
  const fields: SyncFieldDiff[] = [];
  pushIfChanged(fields, 'name', norm(existing.name), norm(mapped.name));
  pushIfChanged(fields, 'description', norm(existing.description), norm(mapped.description));
  return fields.length > 0
    ? { externalId: mapped.externalId, name: mapped.name, action: 'update', fields }
    : null;
}

export function diffCustomer(
  existing: ExistingCustomerRow | undefined,
  mapped: MappedCustomerAndSite['customer'],
): SyncChangeItem | null {
  if (!existing) return { externalId: mapped.externalId, name: mapped.name, action: 'create' };
  const fields: SyncFieldDiff[] = [];
  pushIfChanged(fields, 'name', norm(existing.name), norm(mapped.name));
  pushIfChanged(fields, 'givenName', norm(existing.givenName), norm(mapped.givenName));
  pushIfChanged(fields, 'familyName', norm(existing.familyName), norm(mapped.familyName));
  // Mirror COALESCE: only report email/phone/customerType when currently unset in DB
  if (!norm(existing.email) && norm(mapped.email)) {
    fields.push({ field: 'email', from: null, to: norm(mapped.email) });
  }
  if (!norm(existing.phone) && norm(mapped.phone)) {
    fields.push({ field: 'phone', from: null, to: norm(mapped.phone) });
  }
  if (!norm(existing.customerType) && norm(mapped.customerType)) {
    fields.push({ field: 'customerType', from: null, to: norm(mapped.customerType) });
  }
  if (existing.status !== 'purged') {
    pushIfChanged(fields, 'status', existing.status, mapped.status);
  }
  // Mirror GREATEST: only report lastSessionAt when incoming date is strictly later
  const oldDate = fmtDate(existing.lastSessionAt);
  const newDate = fmtDate(mapped.lastSessionAt);
  if (newDate && (!existing.lastSessionAt || mapped.lastSessionAt!.getTime() > existing.lastSessionAt.getTime())) {
    if (oldDate !== newDate) fields.push({ field: 'lastSessionAt', from: oldDate, to: newDate });
  }
  return fields.length > 0
    ? { externalId: mapped.externalId, name: mapped.name, action: 'update', fields }
    : null;
}

export function diffSite(
  existing: ExistingSiteRow | undefined,
  mapped: MappedCustomerAndSite['defaultSite'],
): SyncChangeItem | null {
  if (!existing) return { externalId: mapped.externalId, name: mapped.name, action: 'create' };
  const fields: SyncFieldDiff[] = [];
  pushIfChanged(fields, 'name', norm(existing.name), norm(mapped.name));
  pushIfChanged(fields, 'address', norm(existing.address), norm(mapped.address));
  return fields.length > 0
    ? { externalId: mapped.externalId, name: mapped.name, action: 'update', fields }
    : null;
}

export function diffEmployee(
  existing: ExistingEmployeeRow | undefined,
  mapped: MappedEmployee,
): SyncChangeItem | null {
  if (!existing) return { externalId: mapped.externalId, name: mapped.displayName, action: 'create' };
  const fields: SyncFieldDiff[] = [];
  pushIfChanged(fields, 'displayName', norm(existing.displayName), norm(mapped.displayName));
  pushIfChanged(fields, 'givenName', norm(existing.givenName), norm(mapped.givenName));
  pushIfChanged(fields, 'familyName', norm(existing.familyName), norm(mapped.familyName));
  pushIfChanged(fields, 'email', norm(existing.email), norm(mapped.email));
  pushIfChanged(
    fields,
    'status',
    existing.isActive ? 'active' : 'inactive',
    mapped.isActive ? 'active' : 'inactive',
  );
  pushIfChanged(fields, 'lastJobDate', fmtDate(existing.lastJobDate), fmtDate(mapped.lastJobDate));
  if (Math.abs((existing.hoursPerMonth ?? 0) - (mapped.hoursPerMonth ?? 0)) >= 0.005) {
    fields.push({
      field: 'hoursPerMonth',
      from: (existing.hoursPerMonth ?? 0).toFixed(2),
      to: (mapped.hoursPerMonth ?? 0).toFixed(2),
    });
  }
  return fields.length > 0
    ? { externalId: mapped.externalId, name: mapped.displayName, action: 'update', fields }
    : null;
}

export async function loadExistingSyncSnapshot(
  db: ChecklistDb,
  tenantId: string,
): Promise<ExistingSyncSnapshot> {
  const [jtRows, custRows, siteRows, empRows] = await Promise.all([
    db.select({ externalId: jobTypes.externalId, name: jobTypes.name, description: jobTypes.description })
      .from(jobTypes)
      .where(and(eq(jobTypes.tenantId, tenantId), eq(jobTypes.externalSource, HEMS_SOURCE_NAME))),
    db.select({
      externalId: customers.externalId,
      name: customers.name,
      givenName: customers.givenName,
      familyName: customers.familyName,
      email: customers.email,
      phone: customers.phone,
      customerType: customers.customerType,
      status: customers.status,
      lastSessionAt: customers.lastSessionAt,
    }).from(customers)
      .where(and(eq(customers.tenantId, tenantId), eq(customers.externalSource, HEMS_SOURCE_NAME))),
    db.select({ externalId: sites.externalId, name: sites.name, address: sites.address })
      .from(sites)
      .where(and(eq(sites.tenantId, tenantId), eq(sites.externalSource, HEMS_SOURCE_NAME))),
    db.select({
      externalId: employees.externalId,
      displayName: employees.displayName,
      givenName: employees.givenName,
      familyName: employees.familyName,
      email: employees.email,
      isActive: employees.isActive,
      lastJobDate: employees.lastJobDate,
      hoursPerMonth: employees.hoursPerMonth,
    }).from(employees)
      .where(and(eq(employees.tenantId, tenantId), eq(employees.externalSource, HEMS_SOURCE_NAME))),
  ]);

  return {
    jobTypes: new Map(jtRows.filter((r) => r.externalId).map((r) => [r.externalId!, { ...r, externalId: r.externalId! }])),
    customers: new Map(custRows.filter((r) => r.externalId).map((r) => [r.externalId!, { ...r, externalId: r.externalId! }])),
    sites: new Map(siteRows.filter((r) => r.externalId).map((r) => [r.externalId!, { ...r, externalId: r.externalId! }])),
    employees: new Map(
      empRows.filter((r) => r.externalId).map((r) => [
        r.externalId!,
        { ...r, externalId: r.externalId!, hoursPerMonth: Number(r.hoursPerMonth ?? 0) },
      ]),
    ),
  };
}
