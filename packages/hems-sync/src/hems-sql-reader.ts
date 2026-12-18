import sql from 'mssql';
import type {
  HemsCustomerRow,
  HemsDataReader,
  HemsDataset,
  HemsEmployeeRow,
  HemsJobRow,
  HemsSqlConfig,
} from './types.js';

/**
 * Strictly whitelisted read-only SELECT queries against HEMS_Econ.
 * Sensitive PII, payroll, bank, and pricing columns are intentionally omitted.
 */
export const HEMS_QUERIES = {
  jobs: `SELECT ID, JobName, RUT, ROT FROM dbo.Jobs ORDER BY ID`,
  customers: `
    SELECT
      c.ID, c.FirstName, c.LastName, c.PopularName,
      c.Street, c.StreetNumber, c.AptNr, c.Zip, c.City,
      c.email, c.phone,
      LTRIM(RTRIM(p.[Plan])) AS PlanLabel,
      s.LatestWorkDate
    FROM dbo.Customers c
    LEFT JOIN dbo.Plans p ON p.ID = c.[Plan]
    LEFT JOIN (
      SELECT CustomerID, MAX(COALESCE(DateActual, StartTimePlanned)) AS LatestWorkDate
      FROM dbo.Schedules
      GROUP BY CustomerID
    ) s ON s.CustomerID = c.ID
    ORDER BY c.ID
  `,
  employees: `
    SELECT
      e.ID, e.FirstName, e.LastName, e.PopularName, e.Mail,
      s.LatestWorkDate
    FROM dbo.Employees e
    LEFT JOIN (
      SELECT COALESCE(EmployeeIDActual, EmployeeIDPlanned) AS EmpID,
             MAX(COALESCE(DateActual, StartTimePlanned)) AS LatestWorkDate
      FROM dbo.Schedules
      GROUP BY COALESCE(EmployeeIDActual, EmployeeIDPlanned)
    ) s ON s.EmpID = e.ID
    ORDER BY e.ID
  `,
  latestScheduleDate: `
    SELECT MAX(COALESCE(DateActual, StartTimePlanned)) AS MaxDate
    FROM dbo.Schedules
  `,
} as const;

interface BookingSignalRow {
  CustomerID: number;
  TotalBookings: number;
  HasRutOrRot: number;
}

function findColumn(cols: string[], candidates: string[]): string | null {
  const lowerMap = new Map(cols.map((c) => [c.toLowerCase(), c]));
  for (const cand of candidates) {
    const hit = lowerMap.get(cand.toLowerCase());
    if (hit) return hit;
  }
  return null;
}

/**
 * Safely inspects read-only `INFORMATION_SCHEMA.COLUMNS` on `dbo.Bookings` (or `dbo.Schedules`)
 * to collect per-customer RUT/ROT entitlement history without assuming fixed column casing.
 */
async function readCustomerBookingSignals(
  pool: sql.ConnectionPool,
): Promise<Map<number, { totalBookings: number; hasRutOrRot: boolean }>> {
  const signals = new Map<number, { totalBookings: number; hasRutOrRot: boolean }>();
  try {
    const schemaRes = await pool.request().query<{ TABLE_NAME: string; COLUMN_NAME: string }>(`
      SELECT TABLE_NAME, COLUMN_NAME
      FROM INFORMATION_SCHEMA.COLUMNS
      WHERE TABLE_SCHEMA = 'dbo' AND TABLE_NAME IN ('Bookings', 'Schedules')
    `);
    const byTable = new Map<string, string[]>();
    for (const row of schemaRes.recordset) {
      const list = byTable.get(row.TABLE_NAME) ?? [];
      list.push(row.COLUMN_NAME);
      byTable.set(row.TABLE_NAME, list);
    }

    let query: string | null = null;
    const bookingCols = byTable.get('Bookings') ?? [];
    const bCust = findColumn(bookingCols, ['CustomerID', 'CustomerId']);
    const bRut = findColumn(bookingCols, ['RUT', 'IsRUT', 'RutEntitled']);
    const bRot = findColumn(bookingCols, ['ROT', 'IsROT', 'RotEntitled']);
    const bJob = findColumn(bookingCols, ['JobID', 'JobId']);

    if (bCust && (bRut || bRot)) {
      const rutExpr = [
        bRut ? `COALESCE(CAST(b.[${bRut}] AS INT), 0)` : null,
        bRot ? `COALESCE(CAST(b.[${bRot}] AS INT), 0)` : null,
      ]
        .filter(Boolean)
        .join(' + ');
      query = `
        SELECT b.[${bCust}] AS CustomerID,
               COUNT(*) AS TotalBookings,
               MAX(CASE WHEN (${rutExpr}) > 0 THEN 1 ELSE 0 END) AS HasRutOrRot
        FROM dbo.Bookings b
        WHERE b.[${bCust}] IS NOT NULL
        GROUP BY b.[${bCust}]
      `;
    } else if (bCust && bJob) {
      query = `
        SELECT b.[${bCust}] AS CustomerID,
               COUNT(*) AS TotalBookings,
               MAX(CASE WHEN COALESCE(CAST(j.RUT AS INT), 0) = 1 OR COALESCE(CAST(j.ROT AS INT), 0) = 1 THEN 1 ELSE 0 END) AS HasRutOrRot
        FROM dbo.Bookings b
        LEFT JOIN dbo.Jobs j ON j.ID = b.[${bJob}]
        WHERE b.[${bCust}] IS NOT NULL
        GROUP BY b.[${bCust}]
      `;
    } else {
      const schedCols = byTable.get('Schedules') ?? [];
      const sCust = findColumn(schedCols, ['CustomerID', 'CustomerId']);
      const sJob = findColumn(schedCols, ['JobID', 'JobId']);
      if (sCust && sJob) {
        query = `
          SELECT s.[${sCust}] AS CustomerID,
                 COUNT(*) AS TotalBookings,
                 MAX(CASE WHEN COALESCE(CAST(j.RUT AS INT), 0) = 1 OR COALESCE(CAST(j.ROT AS INT), 0) = 1 THEN 1 ELSE 0 END) AS HasRutOrRot
          FROM dbo.Schedules s
          LEFT JOIN dbo.Jobs j ON j.ID = s.[${sJob}]
          WHERE s.[${sCust}] IS NOT NULL
          GROUP BY s.[${sCust}]
        `;
      }
    }

    if (!query) return signals;
    const res = await pool.request().query<BookingSignalRow>(query);
    for (const r of res.recordset) {
      signals.set(r.CustomerID, {
        totalBookings: r.TotalBookings ?? 0,
        hasRutOrRot: (r.HasRutOrRot ?? 0) > 0,
      });
    }
  } catch {
    // Non-fatal: name-suffix heuristic still classifies companies cleanly
  }
  return signals;
}

export function createMssqlHemsReader(config: HemsSqlConfig): HemsDataReader {
  return {
    async readDataset(): Promise<HemsDataset> {
      const pool = await sql.connect({
        server: config.host,
        port: config.port,
        database: config.database,
        user: config.user,
        password: config.password,
        options: {
          encrypt: true,
          trustServerCertificate: config.trustServerCertificate,
        },
        requestTimeout: config.requestTimeoutMs ?? 30_000,
      });

      try {
        const [jobsRes, customersRes, employeesRes, latestRes, bookingSignals] = await Promise.all([
          pool.request().query<HemsJobRow>(HEMS_QUERIES.jobs),
          pool.request().query<HemsCustomerRow>(HEMS_QUERIES.customers),
          pool.request().query<HemsEmployeeRow>(HEMS_QUERIES.employees),
          pool.request().query<{ MaxDate: Date | null }>(HEMS_QUERIES.latestScheduleDate),
          readCustomerBookingSignals(pool),
        ]);

        const customers = customersRes.recordset.map((row) => {
          const sig = bookingSignals.get(row.ID);
          if (!sig) return row;
          return {
            ...row,
            TotalBookings: sig.totalBookings,
            HasRutOrRotBooking: sig.hasRutOrRot,
          };
        });

        return {
          jobs: jobsRes.recordset,
          customers,
          employees: employeesRes.recordset,
          latestScheduleDate: latestRes.recordset[0]?.MaxDate ?? null,
        };
      } finally {
        await pool.close();
      }
    },
  };
}
