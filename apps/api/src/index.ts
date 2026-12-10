import { createDb, createDbPool, tenants } from '@checklist/db';
import { HemsEconSyncProvider } from '@checklist/hems-sync';
import { loadConfig } from './config.js';
import { buildServer } from './server.js';
import type { MasterDataSyncProvider } from './types.js';

const DAILY_INTERVAL_MS = 24 * 60 * 60 * 1000;

async function main(): Promise<void> {
  const config = loadConfig();
  const pool = createDbPool({
    connectionString: config.databaseUrl,
    schema: config.databaseSchema,
  });
  let masterDataSyncProvider: MasterDataSyncProvider | undefined;
  if (config.hemsSql) {
    const hems = new HemsEconSyncProvider({ db: createDb(pool), hemsConfig: config.hemsSql });
    masterDataSyncProvider = {
      async sync(tenantId, options) {
        const summary = await hems.sync(tenantId, options);
        return { dryRun: summary.dryRun, summary: summary as unknown as Record<string, unknown> };
      },
    };
  }
  const server = await buildServer({ config, pool, masterDataSyncProvider });
  const { app, ctx } = server;

  let retentionTimer: NodeJS.Timeout | null = null;
  if (ctx.config.enableRetentionTimer) {
    retentionTimer = setInterval(async () => {
      try {
        const allTenants = await ctx.db.select({ id: tenants.id }).from(tenants);
        for (const tenant of allTenants) {
          await ctx.retentionService.runForTenant(tenant.id, false);
        }
      } catch (err) {
        app.log.error({ err }, 'Scheduled retention job failed');
      }
    }, DAILY_INTERVAL_MS);
    retentionTimer.unref();
  }

  const shutdown = async (signal: string) => {
    app.log.info({ signal }, 'Shutting down API server');
    if (retentionTimer) clearInterval(retentionTimer);
    await server.close();
    process.exit(0);
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));

  await app.listen({
    port: ctx.config.port,
    host: ctx.config.host,
  });
}

main().catch((err) => {
  console.error('Failed to start @checklist/api:', err);
  process.exit(1);
});
