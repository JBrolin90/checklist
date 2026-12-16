import type { Command } from 'commander';
import type { AdminHttpClient } from '../http-client.js';
import type { OutputWriter } from './api-commands.js';

export function registerCatalogCommands(
  program: Command,
  getClient: () => AdminHttpClient,
  out: OutputWriter = (line) => console.log(line),
): void {
  program
    .command('seed-catalog')
    .description('Idempotently seed Swedish cleaning job types, room blocks, add-ons, and starter templates')
    .option('--dry-run', 'Preview what would be created without writing to the database')
    .action(async (opts: { dryRun?: boolean }) => {
      const data = await getClient().request<{ summary: Record<string, unknown> }>(
        'POST',
        '/api/v1/admin/seed-catalog',
        { body: { dryRun: Boolean(opts.dryRun) } },
      );
      out(JSON.stringify(data.summary, null, 2));
    });

  program
    .command('list-room-blocks')
    .description('List reusable room/zone blocks in the catalog')
    .action(async () => {
      const data = await getClient().request<{
        roomBlocks: Array<{ id: string; code: string; name: string; category: string; items?: unknown[] }>;
      }>('GET', '/api/v1/room-blocks');
      for (const rb of data.roomBlocks) {
        out(`${rb.id}  ${rb.code}  [${rb.category}]  ${rb.name} (${rb.items?.length ?? 0} items)`);
      }
    });

  program
    .command('list-addons')
    .description('List add-on service packages in the catalog')
    .action(async () => {
      const data = await getClient().request<{
        addons: Array<{
          id: string;
          code: string;
          name: string;
          estimatedMinutes: number;
          defaultPriceOre: number;
          isRutEligible: boolean;
        }>;
      }>('GET', '/api/v1/addons');
      for (const a of data.addons) {
        const sek = (a.defaultPriceOre / 100).toFixed(0);
        out(`${a.id}  ${a.code}  ${a.name}  ${a.estimatedMinutes}m  ${sek} kr  rut=${a.isRutEligible}`);
      }
    });
}
