import { br, colTypeSql, insertTableRows, lit } from "./hems-win-sync-lib.mjs";

export async function rebuildViaStagingAndSwap(sql, dstMasterPool, dstConfig, srcInfo, rowsByTable) {
  const dbName = dstConfig.database;
  const stgName = `${dbName}_staging`;
  await dstMasterPool.request().batch(`
    IF DB_ID(N'${lit(stgName)}') IS NOT NULL
    BEGIN ALTER DATABASE ${br(stgName)} SET SINGLE_USER WITH ROLLBACK IMMEDIATE; DROP DATABASE ${br(stgName)}; END
    CREATE DATABASE ${br(stgName)}
      ON (NAME = N'${lit(stgName)}', FILENAME = N'/var/opt/mssql/data/${lit(stgName)}.mdf', SIZE = 16MB, FILEGROWTH = 16MB)
      LOG ON (NAME = N'${lit(stgName)}_log', FILENAME = N'/var/opt/mssql/data/${lit(stgName)}_log.ldf', SIZE = 16MB, MAXSIZE = 512MB, FILEGROWTH = 16MB)
      COLLATE SQL_Latin1_General_CP1_CI_AS;
    ALTER DATABASE ${br(stgName)} SET RECOVERY SIMPLE;
    ALTER DATABASE ${br(stgName)} SET COMPATIBILITY_LEVEL = 150;
  `);

  const stgPool = await new sql.ConnectionPool({ ...dstConfig, database: stgName }).connect();
  try {
    for (const t of srcInfo.tables) {
      const tCols = srcInfo.cols.filter((c) => c.schema_name === t.schema_name && c.tbl === t.tbl);
      const tIdxs = srcInfo.idxs.filter((i) => i.schema_name === t.schema_name && i.tbl === t.tbl);
      const fullTbl = `${br(t.schema_name)}.${br(t.tbl)}`;
      const defs = tCols.map((c) => {
        const p = [`  ${br(c.col)} ${colTypeSql(c)}`];
        if (c.is_identity) p.push(`IDENTITY(${c.seed_value},${c.increment_value})`);
        p.push(c.is_nullable ? "NULL" : "NOT NULL");
        if (c.default_def) p.push(`CONSTRAINT ${br(c.default_name)} DEFAULT ${c.default_def}`);
        return p.join(" ");
      });
      const pk = tIdxs.find((i) => i.is_primary_key);
      if (pk) defs.push(`  CONSTRAINT ${br(pk.idx)} PRIMARY KEY ${pk.type_desc} (${pk.cols_sql})`);
      await stgPool.request().batch(`CREATE TABLE ${fullTbl} (\n${defs.join(",\n")}\n);`);
      for (const idx of tIdxs.filter((i) => !i.is_primary_key)) {
        await stgPool.request().batch(
          `CREATE ${idx.is_unique ? "UNIQUE " : ""}${idx.type_desc} INDEX ${br(idx.idx)} ON ${fullTbl} (${idx.cols_sql});`
        );
      }
      const tx = new sql.Transaction(stgPool);
      await tx.begin();
      try {
        await insertTableRows(sql, tx, t.schema_name, t.tbl, tCols, rowsByTable.get(`${t.schema_name}.${t.tbl}`) || []);
        await tx.commit();
      } catch (e) { await tx.rollback(); throw e; }
      const stat = srcInfo.tableStats.find((s) => s.schema_name === t.schema_name && s.tbl === t.tbl);
      if (stat && stat.id_last !== null) {
        await stgPool.request().batch(
          `DBCC CHECKIDENT (N'${lit(t.schema_name)}.${lit(t.tbl)}', RESEED, ${Number(stat.id_last)});`
        );
      }
    }

    let pending = srcInfo.mods;
    for (let pass = 1; pass <= 5 && pending.length > 0; pass++) {
      const next = [];
      for (const mod of pending) {
        try { await stgPool.request().batch(mod.definition); } catch (e) { next.push({ ...mod, err: e.message }); }
      }
      if (next.length === pending.length) throw new Error(`Module compile failed: ${next[0].name}: ${next[0].err}`);
      pending = next;
    }
    await dstMasterPool.request().batch(`DBCC CHECKDB (${br(stgName)}) WITH NO_INFOMSGS;`);
  } finally {
    await stgPool.close();
  }

  await dstMasterPool.request().batch(`
    IF DB_ID(N'${lit(dbName)}') IS NOT NULL
    BEGIN ALTER DATABASE ${br(dbName)} SET SINGLE_USER WITH ROLLBACK IMMEDIATE; DROP DATABASE ${br(dbName)}; END
    ALTER DATABASE ${br(stgName)} MODIFY NAME = ${br(dbName)};
  `);
}
