import type { FastifyRequest } from 'fastify';
import type { SupportedLocale, UserRole } from '@checklist/shared';
import type { ApiContext, AuthUser } from '../../types.js';
import { forbidden, notFound, unauthorized } from '../../http-errors.js';

const PUBLIC_EXACT_PATHS = new Set([
  '/health',
  '/ready',
  '/openapi.json',
  '/api/v1/auth/activate',
  '/api/v1/auth/login',
  '/api/v1/auth/refresh',
]);

const SSE_EVENTS_PATH_RE = /^\/api\/v1\/jobs\/[^/]+\/events$/;

export function isPublicPath(url: string): boolean {
  const pathOnly = url.split('?')[0] ?? url;
  return PUBLIC_EXACT_PATHS.has(pathOnly);
}

function toSupportedLocale(value: string | null): SupportedLocale | null {
  if (value === 'en' || value === 'sv' || value === 'es') return value;
  return null;
}

export function createRequireAuth(ctx: ApiContext) {
  return async function requireAuth(request: FastifyRequest): Promise<void> {
    if (isPublicPath(request.url)) {
      return;
    }

    const pathOnly = request.url.split('?')[0] ?? request.url;
    const authHeader = request.headers.authorization;
    let tenantId: string | null = null;
    let userId: string | null = null;

    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.slice('Bearer '.length).trim();
      const claims = ctx.tokens.verifyAccessToken(token);
      if (!claims) {
        throw unauthorized('Invalid or expired access token');
      }
      tenantId = claims.tenantId;
      userId = claims.sub;
    } else if (SSE_EVENTS_PATH_RE.test(pathOnly)) {
      const query = request.query as { ticket?: string } | undefined;
      if (query?.ticket) {
        const consumed = ctx.tokens.consumeSseTicket(query.ticket);
        if (!consumed) {
          throw unauthorized('Invalid or expired SSE ticket');
        }
        tenantId = consumed.tenantId;
        userId = consumed.userId;
      }
    }

    if (!tenantId || !userId) {
      throw unauthorized('Missing authentication credentials');
    }

    const user = await ctx.repos.auth.findUserById(tenantId, userId);
    if (!user || !user.isActive) {
      throw unauthorized('User account is inactive or not found');
    }

    request.authUser = {
      userId: user.id,
      tenantId: user.tenantId,
      username: user.username,
      displayName: user.displayName,
      role: user.role,
      customerId: user.customerId,
      preferredLanguage: toSupportedLocale(user.preferredLanguage),
    };
  };
}

export function getAuthUser(request: FastifyRequest): AuthUser {
  if (!request.authUser) {
    throw unauthorized('Authentication required');
  }
  return request.authUser;
}

export function requireRole(...roles: UserRole[]) {
  const allowed = new Set<UserRole>(roles);
  return async function roleGuard(request: FastifyRequest): Promise<void> {
    const user = getAuthUser(request);
    if (!allowed.has(user.role)) {
      throw forbidden(`Role "${user.role}" is not permitted for this action`);
    }
  };
}

export interface JobAccessCheckDeps {
  findJobById(tenantId: string, jobId: string): Promise<{ id: string; tenantId: string; siteId: string } | null>;
  findSiteById(tenantId: string, siteId: string): Promise<{ id: string; customerId: string } | null>;
  isEmployeeAssigned(tenantId: string, jobId: string, employeeUserId: string): Promise<boolean>;
}

/**
 * Enforces strict tenant isolation and role-based resource ownership on a job.
 */
export async function assertJobAccess(
  deps: JobAccessCheckDeps,
  user: AuthUser,
  jobId: string,
): Promise<{ jobId: string; siteId: string; customerId: string }> {
  const job = await deps.findJobById(user.tenantId, jobId);
  if (!job) {
    throw notFound('Job not found');
  }

  const site = await deps.findSiteById(user.tenantId, job.siteId);
  if (!site) {
    throw notFound('Job site not found');
  }

  if (user.role === 'ops_lead' || user.role === 'sys_admin') {
    return { jobId: job.id, siteId: site.id, customerId: site.customerId };
  }

  if (user.role === 'employee') {
    const assigned = await deps.isEmployeeAssigned(user.tenantId, job.id, user.userId);
    if (!assigned) {
      throw forbidden('Employee is not assigned to this job');
    }
    return { jobId: job.id, siteId: site.id, customerId: site.customerId };
  }

  if (user.role === 'customer') {
    if (!user.customerId || user.customerId !== site.customerId) {
      throw forbidden('Customer cannot access jobs belonging to another customer');
    }
    return { jobId: job.id, siteId: site.id, customerId: site.customerId };
  }

  throw forbidden('Access denied');
}
