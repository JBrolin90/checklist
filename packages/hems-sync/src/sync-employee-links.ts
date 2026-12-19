import { and, eq, sql } from 'drizzle-orm';
import {
  customers,
  employeeCustomerLinks,
  employees,
  users,
  type ChecklistDb,
} from '@checklist/db';
import { HEMS_SOURCE_NAME, type MappedEmployee } from './mappers.js';
import type { HemsEmployeeCustomerRow } from './types.js';

export async function upsertHemsEmployeeRecord(
  db: ChecklistDb,
  tenantId: string,
  input: MappedEmployee,
): Promise<void> {
  const now = new Date();
  const hoursStr = input.hoursPerMonth.toFixed(2);
  const [empRecord] = await db
    .insert(employees)
    .values({
      tenantId,
      displayName: input.displayName,
      givenName: input.givenName,
      familyName: input.familyName,
      email: input.email,
      isActive: input.isActive,
      lastJobDate: input.lastJobDate,
      hoursPerMonth: hoursStr,
      externalSource: input.externalSource,
      externalId: input.externalId,
    })
    .onConflictDoUpdate({
      target: [employees.tenantId, employees.externalSource, employees.externalId],
      set: {
        displayName: input.displayName,
        givenName: input.givenName,
        familyName: input.familyName,
        email: input.email,
        isActive: input.isActive,
        lastJobDate: input.lastJobDate,
        hoursPerMonth: hoursStr,
        updatedAt: now,
      },
    })
    .returning();

  if (empRecord?.id) {
    const [existingLinked] = await db
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.tenantId, tenantId), eq(users.employeeId, empRecord.id)))
      .limit(1);

    if (existingLinked) {
      await db
        .update(users)
        .set({
          displayName: input.displayName,
          givenName: input.givenName,
          familyName: input.familyName,
          email: sql`COALESCE(${users.email}, ${input.email})`,
          roles: sql`CASE WHEN 'employee' = ANY(${users.roles}) THEN ${users.roles} ELSE array_append(${users.roles}, 'employee') END`,
          updatedAt: now,
        })
        .where(and(eq(users.tenantId, tenantId), eq(users.id, existingLinked.id)));
      return;
    }
  }

  await db
    .insert(users)
    .values({
      tenantId,
      username: input.username,
      displayName: input.displayName,
      givenName: input.givenName,
      familyName: input.familyName,
      role: 'employee',
      roles: ['employee'],
      employeeId: empRecord?.id ?? null,
      email: input.email,
      isActive: input.isActive,
      externalSource: input.externalSource,
      externalId: input.externalId,
    })
    .onConflictDoUpdate({
      target: [users.tenantId, users.externalSource, users.externalId],
      set: {
        displayName: input.displayName,
        givenName: input.givenName,
        familyName: input.familyName,
        employeeId: sql`COALESCE(${users.employeeId}, ${empRecord?.id ?? null})`,
        roles: sql`CASE WHEN 'employee' = ANY(${users.roles}) THEN ${users.roles} ELSE array_append(${users.roles}, 'employee') END`,
        email: input.email,
        isActive: input.isActive,
        updatedAt: now,
      },
    });
}

export async function upsertHemsEmployeeCustomerLinks(
  db: ChecklistDb,
  tenantId: string,
  rows: HemsEmployeeCustomerRow[],
): Promise<number> {
  if (rows.length === 0) return 0;

  const [empRows, custRows] = await Promise.all([
    db
      .select({ id: employees.id, externalId: employees.externalId })
      .from(employees)
      .where(and(eq(employees.tenantId, tenantId), eq(employees.externalSource, HEMS_SOURCE_NAME))),
    db
      .select({ id: customers.id, externalId: customers.externalId })
      .from(customers)
      .where(and(eq(customers.tenantId, tenantId), eq(customers.externalSource, HEMS_SOURCE_NAME))),
  ]);

  const empIdByExt = new Map(empRows.filter((r) => r.externalId).map((r) => [r.externalId!, r.id]));
  const custIdByExt = new Map(
    custRows.filter((r) => r.externalId).map((r) => [r.externalId!, r.id]),
  );

  let upserted = 0;
  const now = new Date();
  for (const row of rows) {
    const employeeId = empIdByExt.get(String(row.EmpID));
    const customerId = custIdByExt.get(String(row.CustomerID));
    if (!employeeId || !customerId) continue;
    const rawHours = Number(row.HoursLast30d ?? 0);
    const hoursStr = (Number.isFinite(rawHours) ? Math.round(rawHours * 100) / 100 : 0).toFixed(2);
    await db
      .insert(employeeCustomerLinks)
      .values({
        tenantId,
        employeeId,
        customerId,
        lastJobDate: row.LatestWorkDate ?? null,
        visitCount: Math.max(0, Math.trunc(Number(row.VisitCount ?? 0))),
        hoursLast30d: hoursStr,
        externalSource: HEMS_SOURCE_NAME,
      })
      .onConflictDoUpdate({
        target: [
          employeeCustomerLinks.tenantId,
          employeeCustomerLinks.employeeId,
          employeeCustomerLinks.customerId,
        ],
        set: {
          lastJobDate: row.LatestWorkDate ?? null,
          visitCount: Math.max(0, Math.trunc(Number(row.VisitCount ?? 0))),
          hoursLast30d: hoursStr,
          externalSource: HEMS_SOURCE_NAME,
          updatedAt: now,
        },
      });
    upserted += 1;
  }
  return upserted;
}
