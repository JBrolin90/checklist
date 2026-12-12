import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { AdminHttpClient, ApiError, loadSavedToken, saveToken } from './http-client.js';
import { createProgram } from './index.js';

function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

describe('AdminHttpClient', () => {
  it('attaches Bearer Authorization header when auth is required', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(jsonResponse({ ok: true }));
    const client = new AdminHttpClient({
      baseUrl: 'http://127.0.0.1:3001/',
      token: 'secret-jwt-token',
      fetchImpl: fetchMock,
    });

    const data = await client.get<{ ok: boolean }>('/api/v1/users');
    expect(data).toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe('http://127.0.0.1:3001/api/v1/users');
    expect((init?.headers as Record<string, string>)['Authorization']).toBe(
      'Bearer secret-jwt-token',
    );
  });

  it('omits Authorization header when auth is false and fails closed when token is missing', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(jsonResponse({ status: 'ok' }));
    const client = new AdminHttpClient({
      baseUrl: 'http://127.0.0.1:3001',
      token: null,
      fetchImpl: fetchMock,
    });

    await client.get('/health', false);
    const [, init] = fetchMock.mock.calls[0]!;
    expect((init?.headers as Record<string, string>)['Authorization']).toBeUndefined();

    await expect(client.get('/api/v1/users', true)).rejects.toThrow(/Missing admin auth token/);
  });

  it('throws ApiError with HTTP status and parsed message on non-2xx responses', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockImplementation(async () => jsonResponse({ message: 'Forbidden for role employee' }, 403));
    const client = new AdminHttpClient({
      baseUrl: 'http://127.0.0.1:3001',
      token: 'tok',
      fetchImpl: fetchMock,
    });

    let caught: unknown;
    try {
      await client.post('/api/v1/admin/sync/hems', { dryRun: true });
    } catch (err) {
      caught = err;
    }

    expect(caught).toBeInstanceOf(ApiError);
    expect(caught).toMatchObject({
      name: 'ApiError',
      status: 403,
      message: 'HTTP 403: Forbidden for role employee',
    });
  });

  it('includes field-level validation details in ApiError messages', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      jsonResponse(
        {
          error: 'Validation failed',
          details: [{ path: ['newPassword'], message: 'Too small: expected string to have >=8 characters' }],
        },
        400,
      ),
    );
    const client = new AdminHttpClient({
      baseUrl: 'http://127.0.0.1:3001',
      token: null,
      fetchImpl: fetchMock,
    });
    await expect(client.post('/api/v1/auth/activate', {}, false)).rejects.toThrow(
      'HTTP 400: Validation failed (newPassword: Too small: expected string to have >=8 characters)',
    );
  });

  it('saves and loads tokens from disk securely', async () => {
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'checklist-cli-test-'));
    const tokenPath = path.join(tmpDir, 'token.json');
    try {
      await saveToken('saved-access-token', { tokenPath, refreshToken: 'saved-refresh' });
      const loaded = await loadSavedToken(tokenPath);
      expect(loaded).toBe('saved-access-token');
    } finally {
      await fs.rm(tmpDir, { recursive: true, force: true });
    }
  });
});

describe('checklist-admin CLI commands', () => {
  it('registers all required remote API, config, employee, template, and local DB commands', () => {
    const program = createProgram();
    const names = program.commands.map((cmd) => cmd.name());
    expect(names).toEqual(
      expect.arrayContaining([
        'health', 'activate', 'login', 'invite-user', 'set-user-roles', 'list-users', 'deactivate-user',
        'list-employees', 'invite-employee', 'deactivate-employee',
        'list-customers', 'list-job-types', 'import-template', 'config',
        'sync-hems', 'run-retention', 'migrate', 'bootstrap-admin',
      ]),
    );
    const jobTypesCmd = program.commands.find((cmd) => cmd.name() === 'list-job-types');
    expect(jobTypesCmd?.options.some((o) => o.long === '--lang')).toBe(true);
  });

  it('executes employee commands and list-job-types --lang against the Admin API', async () => {
    const outputs: string[] = [];
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        jsonResponse([{ username: 'anna.s', givenName: 'Anna', familyName: 'Svensson', displayName: 'Anna Svensson', isActive: true }]),
      )
      .mockResolvedValueOnce(jsonResponse({ userId: 'u-1', username: 'erik.l', otp: 'ZXCVBN23', expiresAt: '2026-03-12T12:00:00.000Z' }))
      .mockResolvedValueOnce(jsonResponse({ deactivated: true }))
      .mockResolvedValueOnce(jsonResponse([{ code: 'HOME', name: 'Hemstädning', translatedName: 'Home Cleaning' }]));

    const program = createProgram({
      clientOptions: { baseUrl: 'https://checklist.example.com', token: 'admin-jwt', fetchImpl: fetchMock },
      out: (line) => outputs.push(line),
    });

    await program.parseAsync(['node', 'checklist-admin', 'list-employees']);
    await program.parseAsync(['node', 'checklist-admin', 'invite-employee', 'erik.l', 'Erik', 'Lind', '--lang', 'sv']);
    await program.parseAsync(['node', 'checklist-admin', 'deactivate-employee', 'u-1']);
    await program.parseAsync(['node', 'checklist-admin', 'list-job-types', '--lang', 'en']);

    expect(fetchMock.mock.calls[0]?.[0]).toBe('https://checklist.example.com/api/v1/employees');
    expect(fetchMock.mock.calls[1]?.[0]).toBe('https://checklist.example.com/api/v1/auth/invite');
    expect(fetchMock.mock.calls[1]?.[1]?.body).toBe(
      JSON.stringify({ username: 'erik.l', givenName: 'Erik', familyName: 'Lind', displayName: 'Erik Lind', role: 'employee', preferredLanguage: 'sv' }),
    );
    expect(fetchMock.mock.calls[2]?.[0]).toBe('https://checklist.example.com/api/v1/users/u-1/deactivate');
    expect(fetchMock.mock.calls[3]?.[0]).toBe('https://checklist.example.com/api/v1/job-types?lang=en');
    expect(outputs[0]).toContain('Anna');
  });

  it('executes sync-hems --dry-run and invite-user against the Admin API', async () => {
    const outputs: string[] = [];
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(jsonResponse({ source: 'hems_econ', dryRun: true }))
      .mockResolvedValueOnce(
        jsonResponse({
          userId: '00000000-0000-0000-0000-000000000001',
          username: 'maria.lopez',
          otp: 'ABCDEFGH',
          expiresAt: '2026-03-12T12:00:00.000Z',
        }),
      );

    const program = createProgram({
      clientOptions: {
        baseUrl: 'https://checklist.example.com',
        token: 'admin-jwt',
        fetchImpl: fetchMock,
      },
      out: (line) => outputs.push(line),
    });

    await program.parseAsync(['node', 'checklist-admin', 'sync-hems', '--dry-run']);
    await program.parseAsync([
      'node',
      'checklist-admin',
      'invite-user',
      'maria.lopez',
      'Maria Lopez',
      'employee',
    ]);

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[0]?.[0]).toBe('https://checklist.example.com/api/v1/sync/hems');
    expect(fetchMock.mock.calls[0]?.[1]?.body).toBe(JSON.stringify({ dryRun: true }));

    expect(fetchMock.mock.calls[1]?.[0]).toBe('https://checklist.example.com/api/v1/auth/invite');
    expect(fetchMock.mock.calls[1]?.[1]?.body).toBe(
      JSON.stringify({
        username: 'maria.lopez',
        displayName: 'Maria Lopez',
        role: 'employee',
        roles: ['employee'],
      }),
    );
    expect(outputs[1]).toContain('ABCDEFGH');
  });

  it('supports multi-role invite-user and set-user-roles', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        jsonResponse({ userId: 'u-99', username: 'multi', otp: 'ZXCV2345', expiresAt: '2026-03-12T12:00:00.000Z' }),
      )
      .mockResolvedValueOnce(jsonResponse({ user: { id: 'u-99', role: 'ops_lead', roles: ['ops_lead', 'employee'] } }));

    const program = createProgram({
      clientOptions: { baseUrl: 'https://checklist.example.com', token: 'admin-jwt', fetchImpl: fetchMock },
      out: () => undefined,
    });

    await program.parseAsync([
      'node',
      'checklist-admin',
      'invite-user',
      'multi',
      'Multi User',
      'employee,ops_lead',
    ]);
    await program.parseAsync(['node', 'checklist-admin', 'set-user-roles', 'u-99', 'ops_lead,employee']);

    expect(fetchMock.mock.calls[0]?.[1]?.body).toBe(
      JSON.stringify({
        username: 'multi',
        displayName: 'Multi User',
        role: 'ops_lead',
        roles: ['ops_lead', 'employee'],
      }),
    );
    expect(fetchMock.mock.calls[1]?.[0]).toBe('https://checklist.example.com/api/v1/users/u-99/roles');
    expect(fetchMock.mock.calls[1]?.[1]?.method).toBe('PATCH');
    expect(fetchMock.mock.calls[1]?.[1]?.body).toBe(
      JSON.stringify({ roles: ['ops_lead', 'employee'] }),
    );
  });
});
