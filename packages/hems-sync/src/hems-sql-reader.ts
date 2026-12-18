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
        const [jobsRes, customersRes, employeesRes, latestRes] = await Promise.all([
          pool.request().query<HemsJobRow>(HEMS_QUERIES.jobs),
          pool.request().query<HemsCustomerRow>(HEMS_QUERIES.customers),
          pool.request().query<HemsEmployeeRow>(HEMS_QUERIES.employees),
          pool.request().query<{ MaxDate: Date | null }>(HEMS_QUERIES.latestScheduleDate),
        ]);

        return {
          jobs: jobsRes.recordset,
          customers: customersRes.recordset,
          employees: employeesRes.recordset,
          latestScheduleDate: latestRes.recordset[0]?.MaxDate ?? null,
        };
      } finally {
        await pool.close();
      }
    },
  };
}
