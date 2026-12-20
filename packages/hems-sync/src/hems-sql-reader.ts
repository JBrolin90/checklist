import sql from 'mssql';
import type {
  HemsCustomerRow,
  HemsDataReader,
  HemsDataset,
  HemsEmployeeCustomerRow,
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
      c.RUT AS CustomerRut,
      LTRIM(RTRIM(p.[Plan])) AS PlanLabel,
      s.LatestWorkDate,
      COALESCE(s.TotalBookings, 0) AS TotalBookings,
      COALESCE(s.HasRutOrRotBooking, 0) AS HasRutOrRotBooking
    FROM dbo.Customers c
    LEFT JOIN dbo.Plans p ON p.ID = c.[Plan]
    LEFT JOIN (
      SELECT
        CustomerID,
        MAX(COALESCE(DateActual, StartTimePlanned)) AS LatestWorkDate,
        COUNT(*) AS TotalBookings,
        MAX(CASE WHEN COALESCE(CAST(RUT AS INT), 0) = 1 OR COALESCE(CAST(ROT AS INT), 0) = 1 THEN 1 ELSE 0 END) AS HasRutOrRotBooking
      FROM dbo.Schedules
      GROUP BY CustomerID
    ) s ON s.CustomerID = c.ID
    ORDER BY c.ID
  `,
  employees: `
    WITH latest AS (
      SELECT MAX(COALESCE(DateActual, StartTimePlanned)) AS max_d FROM dbo.Schedules
    )
    SELECT
      e.ID, e.FirstName, e.LastName, e.PopularName, e.Mail,
      s.LatestWorkDate,
      COALESCE(s.HoursLast30d, 0) AS HoursLast30d
    FROM dbo.Employees e
    LEFT JOIN (
      SELECT
        COALESCE(sc.EmployeeIDActual, sc.EmployeeIDPlanned) AS EmpID,
        MAX(COALESCE(sc.DateActual, sc.StartTimePlanned)) AS LatestWorkDate,
        SUM(
          CASE
            WHEN COALESCE(sc.DateActual, sc.StartTimePlanned) >= DATEADD(day, -30, l.max_d)
            THEN COALESCE(sc.DurationActual, sc.DurationPlanned, 0)
            ELSE 0
          END
        ) AS HoursLast30d
      FROM dbo.Schedules sc
      CROSS JOIN latest l
      GROUP BY COALESCE(sc.EmployeeIDActual, sc.EmployeeIDPlanned), l.max_d
    ) s ON s.EmpID = e.ID
    ORDER BY e.ID
  `,
  employeeCustomers: `
    WITH latest AS (
      SELECT MAX(COALESCE(DateActual, StartTimePlanned)) AS max_d FROM dbo.Schedules
    )
    SELECT
      COALESCE(sc.EmployeeIDActual, sc.EmployeeIDPlanned) AS EmpID,
      sc.CustomerID,
      MAX(COALESCE(sc.DateActual, sc.StartTimePlanned)) AS LatestWorkDate,
      COUNT(*) AS VisitCount,
      SUM(
        CASE
          WHEN COALESCE(sc.DateActual, sc.StartTimePlanned) >= DATEADD(day, -30, l.max_d)
          THEN COALESCE(sc.DurationActual, sc.DurationPlanned, 0)
          ELSE 0
        END
      ) AS HoursLast30d
    FROM dbo.Schedules sc
    CROSS JOIN latest l
    WHERE COALESCE(sc.EmployeeIDActual, sc.EmployeeIDPlanned) IS NOT NULL
      AND sc.CustomerID IS NOT NULL
    GROUP BY COALESCE(sc.EmployeeIDActual, sc.EmployeeIDPlanned), sc.CustomerID, l.max_d
  `,
  latestScheduleDate: `
    SELECT MAX(COALESCE(DateActual, StartTimePlanned)) AS MaxDate
    FROM dbo.Schedules
  `,
} as const;

export async function testHemsConnection(
  config: HemsSqlConfig,
): Promise<{ ok: true; database: string } | { ok: false; error: string }> {
  const pool = new sql.ConnectionPool({
    server: config.host,
    port: config.port,
    database: config.database,
    user: config.user,
    password: config.password,
    options: {
      encrypt: true,
      trustServerCertificate: config.trustServerCertificate,
    },
    connectionTimeout: 8_000,
    requestTimeout: 8_000,
  });

  try {
    await pool.connect();
    const res = await pool.request().query<{ dbName: string }>('SELECT DB_NAME() AS dbName');
    return { ok: true, database: res.recordset[0]?.dbName ?? config.database };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  } finally {
    await pool.close().catch(() => undefined);
  }
}

export function createMssqlHemsReader(config: HemsSqlConfig): HemsDataReader {
  return {
    async readDataset(): Promise<HemsDataset> {
      const pool = new sql.ConnectionPool({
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
      await pool.connect();

      try {
        const [jobsRes, customersRes, employeesRes, empCustRes, latestRes] = await Promise.all([
          pool.request().query<HemsJobRow>(HEMS_QUERIES.jobs),
          pool.request().query<HemsCustomerRow>(HEMS_QUERIES.customers),
          pool.request().query<HemsEmployeeRow>(HEMS_QUERIES.employees),
          pool.request().query<HemsEmployeeCustomerRow>(HEMS_QUERIES.employeeCustomers),
          pool.request().query<{ MaxDate: Date | null }>(HEMS_QUERIES.latestScheduleDate),
        ]);

        return {
          jobs: jobsRes.recordset,
          customers: customersRes.recordset,
          employees: employeesRes.recordset,
          employeeCustomers: empCustRes.recordset,
          latestScheduleDate: latestRes.recordset[0]?.MaxDate ?? null,
        };
      } finally {
        await pool.close();
      }
    },
  };
}
