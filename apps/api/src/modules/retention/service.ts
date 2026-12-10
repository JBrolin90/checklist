import type { RetentionRepo } from '@checklist/db';
import type { StorageProvider } from '@checklist/storage';
import type { Clock } from '../../types.js';

export interface RetentionPolicyConfig {
  warnMonths: number;
  inactivateMonths: number;
  purgeYears: number;
}

export interface RetentionRunSummary {
  dryRun: boolean;
  evaluatedAt: string;
  warnedCustomerIds: string[];
  inactivatedCustomerIds: string[];
  purgedCustomerIds: string[];
  deletedPhotoCount: number;
}

function addMonthsUtc(date: Date, months: number): Date {
  const next = new Date(date.getTime());
  next.setUTCMonth(next.getUTCMonth() + months);
  return next;
}

function addYearsUtc(date: Date, years: number): Date {
  const next = new Date(date.getTime());
  next.setUTCFullYear(next.getUTCFullYear() + years);
  return next;
}

export class RetentionService {
  private readonly repo: RetentionRepo;
  private readonly storage: StorageProvider;
  private readonly clock: Clock;
  private readonly policy: RetentionPolicyConfig;

  constructor(deps: {
    repo: RetentionRepo;
    storage: StorageProvider;
    clock: Clock;
    policy: RetentionPolicyConfig;
  }) {
    this.repo = deps.repo;
    this.storage = deps.storage;
    this.clock = deps.clock;
    this.policy = deps.policy;
  }

  async runForTenant(tenantId: string, dryRun = false): Promise<RetentionRunSummary> {
    const now = this.clock.now();
    const inactivateCutoff = addMonthsUtc(now, -this.policy.inactivateMonths);
    const warnCutoff = addMonthsUtc(now, -this.policy.warnMonths);

    const warnedCustomerIds: string[] = [];
    const inactivatedCustomerIds: string[] = [];
    const purgedCustomerIds: string[] = [];
    let deletedPhotoCount = 0;

    // 1. Purge inactive customers whose post-inactivation retention window has elapsed
    const dueForPurge = await this.repo.findCustomersDueForPurge(tenantId, now);
    for (const customer of dueForPurge) {
      purgedCustomerIds.push(customer.id);
      const storageKeys = await this.repo.listPhotoStorageKeysForCustomer(tenantId, customer.id);
      deletedPhotoCount += storageKeys.length;
      if (!dryRun) {
        for (const key of storageKeys) {
          await this.storage.delete(key);
        }
        await this.repo.purgeCustomerData(tenantId, customer.id, now);
      }
    }

    // 2. Auto-inactivate customers inactive for >= 24 months
    const dueForInactivation = await this.repo.findCustomersDueForInactivation(
      tenantId,
      inactivateCutoff,
    );
    const inactivatedSet = new Set<string>();
    for (const customer of dueForInactivation) {
      inactivatedCustomerIds.push(customer.id);
      inactivatedSet.add(customer.id);
      if (!dryRun) {
        const purgeAfterAt = addYearsUtc(now, this.policy.purgeYears);
        await this.repo.markCustomerInactive(tenantId, customer.id, now, purgeAfterAt);
        await this.repo.createNotification(tenantId, {
          recipientRole: 'ops_lead',
          kind: 'customer_auto_inactivated',
          title: `Customer inactivated: ${customer.name}`,
          body: `Customer "${customer.name}" was automatically marked inactive after ${this.policy.inactivateMonths} months without job sessions.`,
          entityType: 'customer',
          entityId: customer.id,
        });
      }
    }

    // 3. Warn O-L for active customers inactive for >= 23 months
    const dueForWarning = await this.repo.findCustomersDueForWarning(tenantId, warnCutoff);
    for (const customer of dueForWarning) {
      if (inactivatedSet.has(customer.id)) continue;
      warnedCustomerIds.push(customer.id);
      if (!dryRun) {
        await this.repo.markCustomerWarned(tenantId, customer.id, now);
        await this.repo.createNotification(tenantId, {
          recipientRole: 'ops_lead',
          kind: 'customer_inactivity_warning',
          title: `Customer inactivity warning: ${customer.name}`,
          body: `Customer "${customer.name}" has had no job sessions for ${this.policy.warnMonths} months and will be auto-inactivated in 1 month.`,
          entityType: 'customer',
          entityId: customer.id,
        });
      }
    }

    return {
      dryRun,
      evaluatedAt: now.toISOString(),
      warnedCustomerIds,
      inactivatedCustomerIds,
      purgedCustomerIds,
      deletedPhotoCount,
    };
  }
}
