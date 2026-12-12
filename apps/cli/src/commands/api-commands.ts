import type { Command } from 'commander';
import {
  SUPPORTED_LOCALES,
  USER_ROLES,
  normalizeUserRoles,
  type AuthTokensResponse,
  type CustomerDto,
  type InviteUserResponse,
  type JobTypeDto,
  type SupportedLocale,
  type UserDto,
  type UserRole,
} from '@checklist/shared';
import type { AdminHttpClient } from '../http-client.js';

export type OutputWriter = (line: string) => void;

function printJson(out: OutputWriter, data: unknown): void {
  out(JSON.stringify(data, null, 2));
}

function parseRole(rawRole: string): UserRole {
  if ((USER_ROLES as readonly string[]).includes(rawRole)) {
    return rawRole as UserRole;
  }
  throw new Error(`Invalid role "${rawRole}". Expected one of: ${USER_ROLES.join(', ')}`);
}

function parseRolesList(rawRoles: string): { role: UserRole; roles: UserRole[] } {
  const parts = rawRoles
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .map(parseRole);
  return normalizeUserRoles(undefined, parts);
}

function parseLocale(rawLang: string): SupportedLocale {
  if ((SUPPORTED_LOCALES as readonly string[]).includes(rawLang)) {
    return rawLang as SupportedLocale;
  }
  throw new Error(
    `Invalid language "${rawLang}". Expected one of: ${SUPPORTED_LOCALES.join(', ')}`,
  );
}

export function registerApiCommands(
  program: Command,
  getClient: () => AdminHttpClient,
  out: OutputWriter = (line) => console.log(line),
): void {
  program
    .command('health')
    .description('Check API server liveness')
    .action(async () => {
      const result = await getClient().get<Record<string, unknown>>('/health', false);
      printJson(out, result);
    });

  program
    .command('activate <username> <otp> <newPassword>')
    .description('Activate an invited/bootstrapped account using its oral OTP and save the access token')
    .option('--tenant-slug <slug>', 'Tenant slug (optional when single-tenant)', 'default')
    .action(async (username: string, otp: string, newPassword: string, opts: { tenantSlug?: string }) => {
      const client = getClient();
      const result = await client.post<AuthTokensResponse>(
        '/api/v1/auth/activate',
        { username, otp, newPassword, tenantSlug: opts.tenantSlug },
        false,
      );
      const savedPath = await client.persistToken(result.accessToken, result.refreshToken);
      out(`Activated and logged in as ${result.user.username} (${result.user.role}). Token saved to ${savedPath}`);
    });

  program
    .command('login <username> <password>')
    .description('Authenticate against the API and save the access token locally')
    .action(async (username: string, password: string) => {
      const client = getClient();
      const result = await client.post<AuthTokensResponse>(
        '/api/v1/auth/login',
        { username, password },
        false,
      );
      const savedPath = await client.persistToken(result.accessToken, result.refreshToken);
      out(`Logged in as ${result.user.username} (${result.user.role}). Token saved to ${savedPath}`);
    });

  program
    .command('invite-user <username> <displayName> [roles]')
    .description('Invite a user (supports comma-separated roles, e.g. ops_lead,employee) and print oral OTP')
    .option('--customer-id <uuid>', 'Customer UUID (required when roles include customer)')
    .option('--given-name <name>', 'Optional given (first) name')
    .option('--family-name <name>', 'Optional family (last) name')
    .option('--email <email>', 'Optional email address')
    .option('--phone <phone>', 'Optional phone number')
    .option('--lang <locale>', 'Optional preferred language (en|sv|es)')
    .action(
      async (
        username: string,
        displayName: string,
        roleArg: string | undefined,
        opts: {
          customerId?: string;
          givenName?: string;
          familyName?: string;
          email?: string;
          phone?: string;
          lang?: string;
        },
      ) => {
        const { role, roles } = parseRolesList(roleArg ?? 'employee');
        const payload: Record<string, unknown> = { username, displayName, role, roles };
        if (opts.customerId) payload['customerId'] = opts.customerId;
        if (opts.givenName) payload['givenName'] = opts.givenName;
        if (opts.familyName) payload['familyName'] = opts.familyName;
        if (opts.email) payload['email'] = opts.email;
        if (opts.phone) payload['phone'] = opts.phone;
        if (opts.lang) payload['preferredLanguage'] = parseLocale(opts.lang);

        const result = await getClient().post<InviteUserResponse>('/api/v1/auth/invite', payload);
        printJson(out, result);
      },
    );

  program
    .command('set-user-roles <userId> <roles>')
    .description('Update roles (comma-separated, e.g. ops_lead,employee) for an existing user')
    .option('--customer-id <uuid>', 'Customer UUID (required when adding customer role)')
    .action(async (userId: string, rolesArg: string, opts: { customerId?: string }) => {
      const { roles } = parseRolesList(rolesArg);
      const body: Record<string, unknown> = { roles };
      if (opts.customerId) body['customerId'] = opts.customerId;
      const result = await getClient().patch<{ user: UserDto }>(
        `/api/v1/users/${encodeURIComponent(userId)}/roles`,
        body,
      );
      printJson(out, result);
    });

  program
    .command('list-users')
    .description('List users in the current tenant')
    .option('--role <role>', 'Filter by role (employee|customer|ops_lead|sys_admin)')
    .action(async (opts: { role?: string }) => {
      const qs = opts.role ? `?role=${encodeURIComponent(parseRole(opts.role))}` : '';
      const result = await getClient().get<UserDto[] | { users: UserDto[] }>(`/api/v1/users${qs}`);
      printJson(out, result);
    });

  program
    .command('deactivate-user <userId>')
    .description('Deactivate a user account by ID')
    .action(async (userId: string) => {
      const result = await getClient().post<Record<string, unknown>>(
        `/api/v1/users/${encodeURIComponent(userId)}/deactivate`,
        {},
      );
      printJson(out, result);
    });

  program
    .command('list-customers')
    .description('List customers in the current tenant')
    .option('--status <status>', 'Filter by status (active|inactivity_warned|inactive|purged)')
    .action(async (opts: { status?: string }) => {
      const qs = opts.status ? `?status=${encodeURIComponent(opts.status)}` : '';
      const result = await getClient().get<CustomerDto[] | { customers: CustomerDto[] }>(
        `/api/v1/customers${qs}`,
      );
      printJson(out, result);
    });

  program
    .command('list-job-types')
    .description('List configured job types')
    .option('--lang <locale>', 'Translate job type names into target language (en|sv|es)')
    .action(async (opts: { lang?: string }) => {
      const qs = opts.lang ? `?lang=${encodeURIComponent(parseLocale(opts.lang))}` : '';
      const result = await getClient().get<JobTypeDto[] | { jobTypes: JobTypeDto[] }>(
        `/api/v1/job-types${qs}`,
      );
      printJson(out, result);
    });

  program
    .command('sync-hems')
    .description('Trigger read-only HEMS_Econ master-data synchronization')
    .option('--dry-run', 'Preview changes without writing master data to PostgreSQL', false)
    .option('--active-window-days <days>', 'Active window in days (default: 180)')
    .action(async (opts: { dryRun?: boolean; activeWindowDays?: string }) => {
      const body: Record<string, unknown> = { dryRun: Boolean(opts.dryRun) };
      if (opts.activeWindowDays !== undefined) {
        const parsed = Number.parseInt(opts.activeWindowDays, 10);
        if (!Number.isFinite(parsed) || parsed <= 0) {
          throw new Error('--active-window-days must be a positive integer');
        }
        body['activeWindowDays'] = parsed;
      }
      const result = await getClient().post<Record<string, unknown>>('/api/v1/sync/hems', body);
      printJson(out, result);
    });

  program
    .command('run-retention')
    .description('Trigger customer inactivity and retention lifecycle job')
    .option('--dry-run', 'Preview retention transitions without mutating data', false)
    .action(async (opts: { dryRun?: boolean }) => {
      const result = await getClient().post<Record<string, unknown>>('/api/v1/retention/run', {
        dryRun: Boolean(opts.dryRun),
      });
      printJson(out, result);
    });
}
