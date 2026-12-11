import type { Command } from 'commander';
import {
  SUPPORTED_LOCALES,
  type InviteUserResponse,
  type SupportedLocale,
  type UserDto,
} from '@checklist/shared';
import type { AdminHttpClient } from '../http-client.js';
import type { OutputWriter } from './api-commands.js';

function printJson(out: OutputWriter, data: unknown): void {
  out(JSON.stringify(data, null, 2));
}

function parseLocale(raw: string): SupportedLocale {
  if ((SUPPORTED_LOCALES as readonly string[]).includes(raw)) {
    return raw as SupportedLocale;
  }
  throw new Error(
    `Invalid language "${raw}". Expected one of: ${SUPPORTED_LOCALES.join(', ')}`,
  );
}

export function registerEmployeeCommands(
  program: Command,
  getClient: () => AdminHttpClient,
  out: OutputWriter = (line) => console.log(line),
): void {
  program
    .command('list-employees')
    .description('List employees in the current tenant')
    .action(async () => {
      const result = await getClient().get<UserDto[] | { employees: UserDto[] }>(
        '/api/v1/employees',
      );
      printJson(out, result);
    });

  program
    .command('invite-employee <username> <givenName> <familyName>')
    .description('Invite an employee with given/family names and print their oral 8-char OTP')
    .option('--lang <locale>', 'Preferred language (en|sv|es)')
    .option('--email <email>', 'Optional email address')
    .option('--phone <phone>', 'Optional phone number')
    .action(
      async (
        username: string,
        givenName: string,
        familyName: string,
        opts: { lang?: string; email?: string; phone?: string },
      ) => {
        const payload: Record<string, unknown> = {
          username,
          givenName,
          familyName,
          displayName: `${givenName} ${familyName}`.trim(),
          role: 'employee',
        };
        if (opts.lang) payload['preferredLanguage'] = parseLocale(opts.lang);
        if (opts.email) payload['email'] = opts.email;
        if (opts.phone) payload['phone'] = opts.phone;

        const result = await getClient().post<InviteUserResponse>('/api/v1/auth/invite', payload);
        printJson(out, result);
      },
    );

  program
    .command('deactivate-employee <employeeId>')
    .description('Deactivate an employee account by ID')
    .action(async (employeeId: string) => {
      const result = await getClient().post<Record<string, unknown>>(
        `/api/v1/users/${encodeURIComponent(employeeId)}/deactivate`,
        {},
      );
      printJson(out, result);
    });
}
