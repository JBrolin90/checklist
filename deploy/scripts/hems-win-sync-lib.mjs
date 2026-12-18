import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

export function loadMssql() {
  const candidates = [
    "/opt/checklist/package.json",
    path.resolve(path.dirname(new URL(import.meta.url).pathname), "../../package.json"),
  ];
  for (const pkgPath of candidates) {
    if (fs.existsSync(pkgPath)) {
      return createRequire(pkgPath)("mssql");
    }
  }
  throw new Error("Could not locate package.json to load mssql");
}

export function br(name) {
  return `[${String(name).replace(/\]/g, "]]")}]`;
}

export function lit(val) {
  return String(val).replace(/'/g, "''");
}

export function colTypeSql(c) {
  const t = c.typ.toLowerCase();
  if (t === "nvarchar" || t === "nchar") {
    return `${t}(${c.max_length === -1 ? "MAX" : c.max_length / 2})`;
  }
  if (t === "varchar" || t === "char") {
    return `${t}(${c.max_length === -1 ? "MAX" : c.max_length})`;
  }
  if (t === "decimal" || t === "numeric") {
    return `${t}(${c.precision}, ${c.scale})`;
  }
  return t;
}

export function mssqlType(sql, c) {
  const t = c.typ.toLowerCase();
  const maxN = c.max_length === -1 ? sql.MAX : c.max_length / 2;
  const maxC = c.max_length === -1 ? sql.MAX : c.max_length;
  const map = {
    bigint: sql.BigInt,
    bit: sql.Bit,
    datetime: sql.DateTime,
    float: sql.Float,
    int: sql.Int,
    money: sql.Money,
    nchar: sql.NChar(maxN),
    nvarchar: sql.NVarChar(maxN),
    real: sql.Real,
    smallint: sql.SmallInt,
    varchar: sql.VarChar(maxC),
    char: sql.Char(maxC),
    decimal: sql.Decimal(c.precision, c.scale),
    numeric: sql.Numeric(c.precision, c.scale),
  };
  if (!map[t]) throw new Error(`Unsupported SQL type: ${c.typ} on ${c.tbl}.${c.col}`);
  return map[t];
}

export async function inspectDatabase(pool) {
  const cols = (await pool.request().query(`
    SELECT s.name AS schema_name, t.name AS tbl, c.column_id, c.name AS col,
           tp.name AS typ, c.max_length, c.precision, c.scale, c.is_nullable, c.is_identity,
           ic.seed_value, ic.increment_value, ic.last_value,
           dc.name AS default_name, dc.definition AS default_def
    FROM sys.tables t
    JOIN sys.schemas s ON t.schema_id = s.schema_id
    JOIN sys.columns c ON t.object_id = c.object_id
    JOIN sys.types tp ON c.user_type_id = tp.user_type_id
    LEFT JOIN sys.identity_columns ic ON c.object_id = ic.object_id AND c.column_id = ic.column_id
    LEFT JOIN sys.default_constraints dc ON c.default_object_id = dc.object_id
    WHERE t.is_ms_shipped = 0
    ORDER BY s.name, t.name, c.column_id
  `)).recordset;

  const idxs = (await pool.request().query(`
    SELECT s.name AS schema_name, t.name AS tbl, i.name AS idx, i.type_desc,
           i.is_primary_key, i.is_unique,
           STRING_AGG(
             QUOTENAME(c.name) + CASE WHEN ic.is_descending_key = 1 THEN ' DESC' ELSE ' ASC' END, ', '
           ) WITHIN GROUP (ORDER BY ic.key_ordinal) AS cols_sql
    FROM sys.tables t
    JOIN sys.schemas s ON t.schema_id = s.schema_id
    JOIN sys.indexes i ON t.object_id = i.object_id
    JOIN sys.index_columns ic ON i.object_id = ic.object_id AND i.index_id = ic.index_id
    JOIN sys.columns c ON ic.object_id = c.object_id AND ic.column_id = c.column_id
    WHERE t.is_ms_shipped = 0 AND i.type > 0
    GROUP BY s.name, t.name, i.name, i.type_desc, i.is_primary_key, i.is_unique
    ORDER BY s.name, t.name, i.is_primary_key DESC, i.name
  `)).recordset;

  const mods = (await pool.request().query(`
    SELECT o.type_desc, o.name, m.definition
    FROM sys.objects o
    JOIN sys.sql_modules m ON o.object_id = m.object_id
    WHERE o.is_ms_shipped = 0
    ORDER BY CASE o.type_desc
      WHEN 'SQL_SCALAR_FUNCTION' THEN 1
      WHEN 'SQL_INLINE_TABLE_VALUED_FUNCTION' THEN 2
      WHEN 'VIEW' THEN 3
      WHEN 'SQL_STORED_PROCEDURE' THEN 4 ELSE 5 END, o.name
  `)).recordset;

  const seen = new Set();
  const tables = [];
  for (const c of cols) {
    const key = `${c.schema_name}.${c.tbl}`;
    if (!seen.has(key)) {
      seen.add(key);
      tables.push({ schema_name: c.schema_name, tbl: c.tbl });
    }
  }

  const tableStats = [];
  for (const t of tables) {
    const r = (await pool.request().query(
      `SELECT COUNT(*) AS rows, CHECKSUM_AGG(BINARY_CHECKSUM(*)) AS csum FROM ${br(t.schema_name)}.${br(t.tbl)};`
    )).recordset[0];
    const idCol = cols.find((c) => c.schema_name === t.schema_name && c.tbl === t.tbl && c.is_identity);
    tableStats.push({
      schema_name: t.schema_name, tbl: t.tbl, rows: r.rows, csum: r.csum,
      id_last: idCol && idCol.last_value !== null ? String(idCol.last_value) : null,
    });
  }

  const colSig = cols.map((c) => `${c.schema_name}.${c.tbl}.${c.col}:${c.typ}(${c.max_length},${c.precision},${c.scale})|${c.is_nullable}|${c.is_identity}(${c.seed_value},${c.increment_value})|${c.default_name || ""}:${c.default_def || ""}`).join("\n");
  const idxSig = idxs.map((i) => `${i.schema_name}.${i.tbl}.${i.idx}:${i.type_desc}|${i.is_primary_key}|${i.is_unique}|${i.cols_sql}`).join("\n");
  const modSig = mods.map((m) => `${m.type_desc}:${m.name}:${m.definition.trim()}`).join("\n---\n");
  return { cols, idxs, mods, tables, tableStats, colSig, idxSig, modSig };
}

export function schemasMatch(src, dst) {
  return src.colSig === dst.colSig && src.idxSig === dst.idxSig && src.modSig === dst.modSig;
}

export function diffChangedTables(src, dst) {
  const dstMap = new Map(dst.tableStats.map((t) => [`${t.schema_name}.${t.tbl}`, t]));
  return src.tableStats.filter((s) => {
    const d = dstMap.get(`${s.schema_name}.${s.tbl}`);
    return !d || s.rows !== d.rows || s.csum !== d.csum || s.id_last !== d.id_last;
  });
}

export async function readTablesData(srcPool, tablesToRead, cols) {
  const rowsByTable = new Map();
  for (const t of tablesToRead) {
    const tCols = cols.filter((c) => c.schema_name === t.schema_name && c.tbl === t.tbl);
    const colList = tCols.map((c) => br(c.col)).join(", ");
    const res = await srcPool.request().query(`SELECT ${colList} FROM ${br(t.schema_name)}.${br(t.tbl)};`);
    rowsByTable.set(`${t.schema_name}.${t.tbl}`, res.recordset);
  }
  return rowsByTable;
}

export async function insertTableRows(sql, tx, schemaName, tbl, tCols, rows) {
  if (rows.length === 0) return;
  const fullTbl = `${br(schemaName)}.${br(tbl)}`;
  const colList = tCols.map((c) => br(c.col)).join(", ");
  const idCol = tCols.find((c) => c.is_identity);
  const batchSize = Math.max(1, Math.floor(900 / tCols.length));

  if (idCol) await new sql.Request(tx).batch(`SET IDENTITY_INSERT ${fullTbl} ON;`);
  for (let start = 0; start < rows.length; start += batchSize) {
    const slice = rows.slice(start, start + batchSize);
    const req = new sql.Request(tx);
    const values = slice.map((row, rIdx) => {
      const params = tCols.map((c, cIdx) => {
        const p = `p_${rIdx}_${cIdx}`;
        const v = row[c.col];
        req.input(p, mssqlType(sql, c), v === undefined ? null : v);
        return `@${p}`;
      });
      return `(${params.join(", ")})`;
    });
    await req.query(`INSERT INTO ${fullTbl} (${colList}) VALUES ${values.join(", ")};`);
  }
  if (idCol) await new sql.Request(tx).batch(`SET IDENTITY_INSERT ${fullTbl} OFF;`);
}

export async function syncTablesInTransaction(sql, dstPool, tablesToSync, cols, rowsByTable, srcInfo) {
  const tx = new sql.Transaction(dstPool);
  await tx.begin();
  try {
    for (const t of tablesToSync) {
      const fullTbl = `${br(t.schema_name)}.${br(t.tbl)}`;
      const tCols = cols.filter((c) => c.schema_name === t.schema_name && c.tbl === t.tbl);
      const rows = rowsByTable.get(`${t.schema_name}.${t.tbl}`) || [];
      await new sql.Request(tx).batch(`DELETE FROM ${fullTbl};`);
      await insertTableRows(sql, tx, t.schema_name, t.tbl, tCols, rows);
    }
    await tx.commit();
  } catch (err) {
    await tx.rollback();
    throw err;
  }

  for (const t of tablesToSync) {
    const stat = srcInfo.tableStats.find((s) => s.schema_name === t.schema_name && s.tbl === t.tbl);
    if (stat && stat.id_last !== null) {
      await dstPool.request().batch(
        `DBCC CHECKIDENT (N'${lit(t.schema_name)}.${lit(t.tbl)}', RESEED, ${Number(stat.id_last)});`
      );
    }
  }
}
