import type { CustomerStatus, CustomerType } from '@checklist/shared';
import type { HemsCustomerRow, HemsEmployeeRow, HemsJobRow } from './types.js';

export const HEMS_SOURCE_NAME = 'hems_econ' as const;

/**
 * Sensitive PII, payroll, bank, and pricing columns in HEMS_Econ that MUST
 * NEVER be queried, mapped, or stored in PostgreSQL.
 */
export const EXCLUDED_SENSITIVE_COLUMNS = [
  'PersonalNumber',
  'SalaryPerHour',
  'PayDay',
  'TaxTable',
  'SocialFee',
  'Bank',
  'Account',
  'PriceLow',
  'PriceHigh',
  'CreditDays',
  'InvoiceFolder',
] as const;

export function formatDisplayName(
  popularName: string | null | undefined,
  firstName: string | null | undefined,
  lastName: string | null | undefined,
  fallbackLabel: string,
): string {
  const combined = [firstName?.trim(), lastName?.trim()].filter(Boolean).join(' ');
  if (combined) return combined;
  const popular = popularName?.trim();
  return popular || fallbackLabel;
}

export interface AddressFields {
  Street?: string | null;
  StreetNumber?: string | null;
  AptNr?: string | null;
  Zip?: string | null;
  City?: string | null;
}

export function formatAddress(row: AddressFields): string {
  const apt = row.AptNr?.trim();
  const streetPart = [row.Street?.trim(), row.StreetNumber?.trim(), apt ? `lgh ${apt}` : '']
    .filter(Boolean)
    .join(' ');
  const cityPart = [row.Zip?.trim(), row.City?.trim()].filter(Boolean).join(' ');
  return [streetPart, cityPart].filter(Boolean).join(', ');
}

function normalizeIdentifierPart(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/^[-._]+|[-._]+$/g, '');
}

/**
 * Builds a deterministic, unique username matching `@checklist/shared`'s `usernameSchema`
 * (`^[a-zA-Z0-9._-]+$`, 3..64 chars). Always includes the HEMS employee ID suffix so
 * distinct employees can never collide on username.
 */
export function buildEmployeeUsername(
  id: number,
  email?: string | null,
  firstName?: string | null,
  lastName?: string | null,
): string {
  const suffix = `-${id}`;
  const localEmail = email?.trim().split('@')[0] ?? '';
  const nameFallback = [firstName?.trim(), lastName?.trim()].filter(Boolean).join('.');
  const base = normalizeIdentifierPart(localEmail || nameFallback);

  if (!base) {
    return `hems-emp-${id}`;
  }
  const maxBaseLen = Math.max(1, 64 - suffix.length);
  const trimmedBase = base.slice(0, maxBaseLen).replace(/[-._]+$/g, '') || 'emp';
  return `${trimmedBase}${suffix}`;
}

export function buildJobTypeCode(id: number, jobName?: string | null): string {
  const slug = normalizeIdentifierPart(jobName ?? '').slice(0, 32);
  return slug ? `hems-${slug}-${id}` : `hems-job-${id}`;
}

export interface MappedJobType {
  externalSource: typeof HEMS_SOURCE_NAME;
  externalId: string;
  code: string;
  name: string;
  description: string | null;
  sourceLanguage: string;
}

export function mapHemsJobRow(row: HemsJobRow): MappedJobType {
  const flags: string[] = [];
  if (row.RUT) flags.push('RUT');
  if (row.ROT) flags.push('ROT');
  return {
    externalSource: HEMS_SOURCE_NAME,
    externalId: String(row.ID),
    code: buildJobTypeCode(row.ID, row.JobName),
    name: row.JobName?.trim() || `Job #${row.ID}`,
    description: flags.length > 0 ? `HEMS_Econ (${flags.join('/')})` : null,
    sourceLanguage: 'sv',
  };
}

/**
 * Detects Swedish company legal entity suffixes (`AB`, `HB`, `KB`, `BRF`, `Aktiebolag`,
 * `Handelsbolag`, `Kommanditbolag`, `Ek. för.`) using word boundaries so ordinary names
 * (e.g., `Jakob`, `Nabila`) are never misclassified.
 */
const SWEDISH_COMPANY_NAME_RE =
  /(?:^|[\s,(])(?:ab|aktiebolag|hb|handelsbolag|kb|kommanditbolag|brf|bostadsrättsförening|ek\.?\s*för\.?)(?:$|[\s,).])/i;

/**
 * Classifies a HEMS_Econ customer as `'company'`, `'private'`, or `null` (unclassified):
 * 1. Swedish company legal entity suffix in name (`AB`, `BRF`, `HB`, `KB`, etc.) → `'company'`.
 * 2. Any RUT/ROT-entitled schedule history or `Customers.RUT = true` → `'private'`.
 * 3. Existing schedule history with zero RUT/ROT entitlements → `'company'`.
 * 4. Explicit `Customers.RUT = false` with no RUT/ROT schedules → `'company'`.
 * 5. Otherwise `null` (left unclassified for manual editing by an Operation Lead).
 */
export function classifyHemsCustomerType(input: {
  nameCandidates: Array<string | null | undefined>;
  customerRut?: boolean | number | null;
  totalBookings?: number | null;
  hasRutOrRotBooking?: boolean | number | null;
}): CustomerType | null {
  for (const raw of input.nameCandidates) {
    if (raw && SWEDISH_COMPANY_NAME_RE.test(raw.trim())) {
      return 'company';
    }
  }
  const hasRutOrRot = Boolean(input.hasRutOrRotBooking);
  if (hasRutOrRot || Boolean(input.customerRut)) return 'private';
  if (
    (input.totalBookings ?? 0) > 0 &&
    input.hasRutOrRotBooking !== undefined &&
    input.hasRutOrRotBooking !== null
  ) {
    return 'company';
  }
  if (input.customerRut === false || input.customerRut === 0) return 'company';
  return null;
}

export interface MappedCustomerAndSite {
  isActive: boolean;
  customer: {
    externalSource: typeof HEMS_SOURCE_NAME;
    externalId: string;
    name: string;
    givenName: string | null;
    familyName: string | null;
    email: string | null;
    phone: string | null;
    customerType: CustomerType | null;
    status: CustomerStatus;
    lastSessionAt: Date | null;
  };
  defaultSite: {
    externalSource: typeof HEMS_SOURCE_NAME;
    externalId: string;
    name: string;
    address: string;
  };
}

export function formatPremiseName(
  row: Pick<HemsCustomerRow, 'Street' | 'StreetNumber' | 'City'>,
  fallback: string,
): string {
  const streetLine = [row.Street?.trim(), row.StreetNumber?.trim()].filter(Boolean).join(' ');
  const city = row.City?.trim() || '';
  const combined = [streetLine, city].filter(Boolean).join(', ');
  return combined || fallback;
}

export function mapHemsCustomerRow(
  row: HemsCustomerRow,
  cutoffMs: number,
): MappedCustomerAndSite {
  const isActive = row.LatestWorkDate ? row.LatestWorkDate.getTime() >= cutoffMs : false;
  const givenName = row.FirstName?.trim() || null;
  const familyName = row.LastName?.trim() || null;
  const email = row.email?.trim().toLowerCase() || null;
  const phone = row.phone?.trim() || null;
  const displayName = formatDisplayName(
    row.PopularName,
    row.FirstName,
    row.LastName,
    `Customer #${row.ID}`,
  );
  const customerType = classifyHemsCustomerType({
    nameCandidates: [displayName, row.PopularName, row.FirstName, row.LastName],
    customerRut: row.CustomerRut,
    totalBookings: row.TotalBookings,
    hasRutOrRotBooking: row.HasRutOrRotBooking,
  });
  const address = formatAddress(row);
  const defaultSiteName = formatPremiseName(row, displayName);

  return {
    isActive,
    customer: {
      externalSource: HEMS_SOURCE_NAME,
      externalId: String(row.ID),
      name: displayName,
      givenName,
      familyName,
      email,
      phone,
      customerType,
      status: isActive ? 'active' : 'inactive',
      lastSessionAt: row.LatestWorkDate ?? null,
    },
    defaultSite: {
      externalSource: HEMS_SOURCE_NAME,
      externalId: `customer-${row.ID}-default`,
      name: defaultSiteName,
      address,
    },
  };
}

export interface MappedEmployee {
  externalSource: typeof HEMS_SOURCE_NAME;
  externalId: string;
  username: string;
  displayName: string;
  givenName: string | null;
  familyName: string | null;
  email: string | null;
  isActive: boolean;
  lastJobDate: Date | null;
  hoursPerMonth: number;
}

export function mapHemsEmployeeRow(row: HemsEmployeeRow, cutoffMs: number): MappedEmployee {
  const email = row.Mail?.trim().toLowerCase() || null;
  const givenName = row.FirstName?.trim() || null;
  const familyName = row.LastName?.trim() || null;
  const isRecent = row.LatestWorkDate ? row.LatestWorkDate.getTime() >= cutoffMs : false;
  const rawHours = Number(row.HoursLast30d ?? 0);
  const hoursPerMonth = Number.isFinite(rawHours) ? Math.round(rawHours * 100) / 100 : 0;
  return {
    externalSource: HEMS_SOURCE_NAME,
    externalId: String(row.ID),
    username: buildEmployeeUsername(row.ID, email, row.FirstName, row.LastName),
    displayName: formatDisplayName(
      row.PopularName,
      row.FirstName,
      row.LastName,
      `Employee #${row.ID}`,
    ),
    givenName,
    familyName,
    email,
    isActive: isRecent,
    lastJobDate: row.LatestWorkDate ?? null,
    hoursPerMonth,
  };
}
