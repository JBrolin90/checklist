#!/usr/bin/env node
import fs from "node:fs";
import net from "node:net";
import {
  diffChangedTables,
  inspectDatabase,
  lit,
  loadMssql,
  readTablesData,
  schemasMatch,
  syncTablesInTransaction,
} from "./hems-win-sync-lib.mjs";
import { rebuildViaStagingAndSwap } from "./hems-win-sync-rebuild.mjs";

function loadEnvFile(filePath, override = false) {
  if (!fs.existsSync(filePath)) return {};
  const out = {};
  for (const line of fs.readFileSync(filePath, "utf8").split(/\r?\n/)) {
    if (!line || line.startsWith("#") || !line.includes("=")) continue;
    const idx = line.indexOf("=");
    const k = line.slice(0, idx).trim();
    const v = line.slice(idx + 1).trim();
    out[k] = v;
    if (override || !(k in process.env)) process.env[k] = v;
  }
  return out;
}

function tcpProbe(host, port, timeoutMs) {
  return new Promise((resolve) => {
    const sock = net.createConnection({ host, port });
    let done = false;
    const finish = (ok, reason) => {
      if (done) return;
      done = true;
      sock.destroy();
      resolve({ ok, reason });
    };
    sock.setTimeout(timeoutMs, () => finish(false, `timeout after ${timeoutMs}ms`));
    sock.once("connect", () => finish(true, "connected"));
    sock.once("error", (err) => finish(false, err.code || err.message));
  });
}

function isTransientNetworkErr(err) {
  const code = err?.code || err?.originalError?.code || "";
  const msg = String(err?.message || "");
  return (
    ["ETIMEDOUT", "ECONNREFUSED", "EHOSTUNREACH", "ENETUNREACH", "ECONNRESET", "ESOCKET", "ETIMEOUT"].includes(code) ||
    /timed?\s*out|failed to connect|connection lost|socket hang up|econnreset|ehostunreach/i.test(msg)
  );
}

async function main() {
  const t0 = Date.now();
  loadEnvFile("/etc/checklist/hems-win-sync.env");
  loadEnvFile("/etc/checklist/mssql.env");

  const winHost = process.env.HEMS_WIN_HOST || "192.168.2.217";
  const winPort = Number(process.env.HEMS_WIN_PORT || 1433);
  const dbName = process.env.HEMS_WIN_DATABASE || "HEMS_Econ";
  const winUser = process.env.HEMS_WIN_USER || "sa";
  const winPassword = process.env.HEMS_WIN_PASSWORD || process.env.MSSQL_SA_PASSWORD || "";
  const timeoutMs = Number(process.env.HEMS_WIN_CONNECT_TIMEOUT_MS || 5000);
  const localHost = process.env.HEMS_LOCAL_HOST || "127.0.0.1";
  const localPort = Number(process.env.HEMS_LOCAL_PORT || 1433);
  const localPassword = process.env.MSSQL_SA_PASSWORD || winPassword;
  const forceSync = process.env.HEMS_WIN_SYNC_FORCE === "1";

  const probe = await tcpProbe(winHost, winPort, timeoutMs);
  if (!probe.ok) {
    console.log(`[hems-win-sync] SKIP: ${winHost}:${winPort} offline/unreachable (${probe.reason})`);
    return;
  }

  const sql = loadMssql();
  const srcConfig = {
    server: winHost, port: winPort, user: winUser, password: winPassword, database: dbName,
    options: { encrypt: false, trustServerCertificate: true, useUTC: true },
    connectionTimeout: timeoutMs, requestTimeout: 60000,
  };
  const dstConfig = {
    server: localHost, port: localPort, user: "sa", password: localPassword, database: dbName,
    options: { encrypt: false, trustServerCertificate: true, useUTC: true },
    connectionTimeout: 10000, requestTimeout: 120000,
  };

  let srcPool = null;
  let dstPool = null;
  let dstMasterPool = null;
  try {
    let srcInfo;
    let rowsByTable;
    let schemaMatches;
    let changed;
    try {
      srcPool = await new sql.ConnectionPool(srcConfig).connect();
      dstPool = await new sql.ConnectionPool(dstConfig).connect();
      srcInfo = await inspectDatabase(srcPool);
      const dstInfo = await inspectDatabase(dstPool);
      schemaMatches = schemasMatch(srcInfo, dstInfo);
      changed = diffChangedTables(srcInfo, dstInfo);

      const totalRows = srcInfo.tableStats.reduce((sum, t) => sum + t.rows, 0);
      if (schemaMatches && changed.length === 0 && !forceSync) {
        console.log(`[hems-win-sync] OK: ${dbName} already in sync (${srcInfo.tables.length} tables, ${totalRows} rows, 0 diffs)`);
        return;
      }
      const tablesToRead = !schemaMatches || forceSync ? srcInfo.tables : changed;
      rowsByTable = await readTablesData(srcPool, tablesToRead, srcInfo.cols);
    } catch (err) {
      if (isTransientNetworkErr(err)) {
        console.log(`[hems-win-sync] SKIP: source read timed out/disconnected (${err.message})`);
        return;
      }
      throw err;
    } finally {
      if (srcPool) { await srcPool.close().catch(() => {}); srcPool = null; }
    }

    if (schemaMatches) {
      const targetTables = forceSync ? srcInfo.tables : changed;
      await syncTablesInTransaction(sql, dstPool, targetTables, srcInfo.cols, rowsByTable, srcInfo);
    } else {
      await dstPool.close();
      dstPool = null;
      dstMasterPool = await new sql.ConnectionPool({ ...dstConfig, database: "master" }).connect();
      await rebuildViaStagingAndSwap(sql, dstMasterPool, dstConfig, srcInfo, rowsByTable);
      dstPool = await new sql.ConnectionPool(dstConfig).connect();
    }

    const verifyInfo = await inspectDatabase(dstPool);
    const remainingDiffs = diffChangedTables(srcInfo, verifyInfo);
    if (!schemasMatch(srcInfo, verifyInfo) || remainingDiffs.length > 0) {
      throw new Error(`Post-sync parity mismatch on: ${remainingDiffs.map((d) => d.tbl).join(", ")}`);
    }

    const logRes = await dstPool.request().query(`SELECT CAST(size * 8.0 / 1024 AS FLOAT) AS log_mb FROM sys.database_files WHERE type_desc = 'LOG';`);
    const logMb = logRes.recordset[0]?.log_mb ?? 0;
    if (logMb > 64) {
      await dstPool.request().batch(`DBCC SHRINKFILE (N'${lit(dbName)}_log', 16);`);
    }

    const updatedCount = !schemaMatches || forceSync ? srcInfo.tables.length : changed.length;
    const totalRows = verifyInfo.tableStats.reduce((sum, t) => sum + t.rows, 0);
    const elapsed = ((Date.now() - t0) / 1000).toFixed(1);
    console.log(`[hems-win-sync] SYNCED: ${updatedCount} tables updated, ${totalRows} total rows, checksums verified in ${elapsed}s`);
  } finally {
    if (srcPool) await srcPool.close().catch(() => {});
    if (dstPool) await dstPool.close().catch(() => {});
    if (dstMasterPool) await dstMasterPool.close().catch(() => {});
  }
}

main().catch((err) => {
  console.error("[hems-win-sync] ERROR:", err);
  process.exit(1);
});
