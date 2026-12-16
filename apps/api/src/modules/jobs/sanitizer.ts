import type { JobDto } from '@checklist/shared';
import type { AuthUser } from '../../types.js';
import { hasRole } from '../auth/guard.js';

export function canViewJobPricing(actor: AuthUser): boolean {
  return hasRole(actor, 'ops_lead', 'sys_admin', 'customer');
}

/**
 * Fail-closed DTO sanitizer: strips all pricing fields (`priceSnapshot`, `appliedPriceOre`)
 * when the caller only holds the `employee` role.
 */
export function sanitizeJobDtoForActor(actor: AuthUser, job: JobDto): JobDto {
  if (canViewJobPricing(actor)) return job;
  const { priceSnapshot: _removed, ...rest } = job;
  return {
    ...rest,
    ...(job.addons
      ? {
          addons: job.addons.map(({ appliedPriceOre: _p, ...addonRest }) => ({
            ...addonRest,
            appliedPriceOre: null,
          })),
        }
      : {}),
  };
}

export function sanitizeJobSummaryForActor<
  T extends { priceSnapshot?: unknown },
>(actor: AuthUser, job: T): T {
  if (canViewJobPricing(actor)) return job;
  const { priceSnapshot: _removed, ...rest } = job;
  return rest as T;
}
