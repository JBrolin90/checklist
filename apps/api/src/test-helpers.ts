import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { TranslationBatchResult, TranslationContext, TranslationItemInput, TranslationProvider } from '@checklist/llm';
import type { Clock } from './types.js';
import type { BuiltServer } from './server.js';
import { hashPassword } from './modules/auth/password.js';

export const TEST_SCHEMA = process.env.TEST_DATABASE_SCHEMA || 'checklist_test';

export function loadTestDatabaseUrl(): string {
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL;
  const rootEnv = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    '..',
    '..',
    '..',
    '.env',
  );
  if (fs.existsSync(rootEnv)) {
    const content = fs.readFileSync(rootEnv, 'utf8');
    const match = content.match(/^DATABASE_URL=(.+)$/m);
    if (match?.[1]) return match[1].trim().replace(/^['"]|['"]$/g, '');
  }
  throw new Error('DATABASE_URL not found in environment or root .env');
}

export class MutableClock implements Clock {
  private current: Date;

  constructor(iso: string) {
    this.current = new Date(iso);
  }

  now(): Date {
    return new Date(this.current.getTime());
  }

  set(iso: string): void {
    this.current = new Date(iso);
  }
}

export class MockTranslationProvider implements TranslationProvider {
  calls = 0;
  shouldFail = false;

  async translateBatch(
    items: TranslationItemInput[],
    targetLanguage: string,
    _context: TranslationContext,
  ): Promise<TranslationBatchResult> {
    this.calls++;
    if (this.shouldFail) {
      throw new Error('LLM endpoint unreachable');
    }
    const translations: Record<string, string> = {};
    for (const item of items) {
      translations[item.key] = `[${targetLanguage}] ${item.text}`;
    }
    return {
      translations,
      modelName: 'mock-qwen4',
      degradedKeys: [],
    };
  }
}

export function buildMultipartJpeg(
  jpegBytes: Buffer,
  filename = 'exception.jpg',
  extraFields: Record<string, string> = {},
): { payload: Buffer; contentType: string } {
  const boundary = '----ChecklistTestBoundary7MA4YWxkTrZu0gW';
  const parts: Buffer[] = [];

  for (const [name, value] of Object.entries(extraFields)) {
    parts.push(
      Buffer.from(
        `--${boundary}\r\nContent-Disposition: form-data; name="${name}"\r\n\r\n${value}\r\n`,
      ),
    );
  }

  parts.push(
    Buffer.from(
      `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${filename}"\r\nContent-Type: image/jpeg\r\n\r\n`,
    ),
  );
  parts.push(jpegBytes);
  parts.push(Buffer.from(`\r\n--${boundary}--\r\n`));

  return {
    payload: Buffer.concat(parts),
    contentType: `multipart/form-data; boundary=${boundary}`,
  };
}

export async function seedTenantAndLogin(
  server: BuiltServer,
  slug: string,
  username: string,
  role: 'ops_lead' | 'sys_admin' | 'employee' | 'customer',
  customerId: string | null = null,
): Promise<{ tenantId: string; userId: string; accessToken: string }> {
  const tenant =
    (await server.ctx.repos.auth.findTenantBySlug(slug)) ??
    (await server.ctx.repos.auth.createTenant({ slug, name: `Tenant ${slug}` }));
  const passwordHash = await hashPassword('SuperSecret123!');
  const user = await server.ctx.repos.auth.createUser(tenant.id, {
    username,
    displayName: username,
    role,
    customerId,
    passwordHash,
  });
  const loginRes = await server.app.inject({
    method: 'POST',
    url: '/api/v1/auth/login',
    headers: { 'x-tenant-slug': slug },
    payload: { username, password: 'SuperSecret123!' },
  });
  if (loginRes.statusCode !== 200) {
    throw new Error(`Seed login failed: ${loginRes.statusCode} ${loginRes.body}`);
  }
  const body = loginRes.json() as { accessToken: string };
  return { tenantId: tenant.id, userId: user.id, accessToken: body.accessToken };
}

export async function setupOpsScenario(server: BuiltServer) {
  const ol = await seedTenantAndLogin(server, 'ops-tenant', 'ops_lead_1', 'ops_lead');
  const emp1 = await seedTenantAndLogin(server, 'ops-tenant', 'emp_1', 'employee');
  const emp2 = await seedTenantAndLogin(server, 'ops-tenant', 'emp_2', 'employee');
  const empUnassigned = await seedTenantAndLogin(server, 'ops-tenant', 'emp_3', 'employee');

  const cRes = await server.app.inject({
    method: 'POST',
    url: '/api/v1/customers',
    headers: { authorization: `Bearer ${ol.accessToken}` },
    payload: { name: 'Nordic Office AB', defaultRequiresSignoff: true, defaultSiteName: 'Site North' },
  });
  const { customer, site: site1 } = cRes.json() as { customer: { id: string }; site: { id: string } };
  const custUser = await seedTenantAndLogin(server, 'ops-tenant', 'cust_nordic', 'customer', customer.id);
  const otherCust = await server.ctx.repos.master.createCustomer(ol.tenantId, { name: 'Other Corp' });
  const otherCustUser = await seedTenantAndLogin(server, 'ops-tenant', 'cust_other', 'customer', otherCust.id);

  const jtRes = await server.app.inject({
    method: 'POST',
    url: '/api/v1/job-types',
    headers: { authorization: `Bearer ${ol.accessToken}` },
    payload: { code: 'OFFICE_STD', name: 'Office Cleaning' },
  });
  const { jobType } = jtRes.json() as { jobType: { id: string } };

  const tplRes = await server.app.inject({
    method: 'POST',
    url: '/api/v1/templates',
    headers: { authorization: `Bearer ${ol.accessToken}` },
    payload: {
      jobTypeId: jobType.id,
      name: 'Standard Office',
      items: [
        { itemKey: 'desk', sourceLanguage: 'sv', sourceText: 'Torka skrivbord', sortOrder: 1 },
        { itemKey: 'trash', sourceLanguage: 'es', sourceText: 'Vaciar papeleras', sortOrder: 2 },
      ],
    },
  });
  const { template, items: tplItems } = tplRes.json() as {
    template: { id: string };
    items: Array<{ id: string; itemKey: string }>;
  };

  await server.app.inject({
    method: 'POST',
    url: '/api/v1/site-overrides',
    headers: { authorization: `Bearer ${ol.accessToken}` },
    payload: { siteId: site1.id, templateId: template.id, overrideType: 'subtract', targetTemplateItemId: tplItems[1]!.id },
  });
  await server.app.inject({
    method: 'POST',
    url: '/api/v1/site-overrides',
    headers: { authorization: `Bearer ${ol.accessToken}` },
    payload: { siteId: site1.id, templateId: template.id, overrideType: 'add', sourceLanguage: 'sv', sourceText: 'Rengör kaffemaskin', sortOrder: 3 },
  });

  const jobRes = await server.app.inject({
    method: 'POST',
    url: '/api/v1/jobs',
    headers: { authorization: `Bearer ${ol.accessToken}` },
    payload: { siteId: site1.id, jobTypeId: jobType.id, scheduledDate: '2026-01-15', employeeUserIds: [emp1.userId, emp2.userId] },
  });
  const { job } = jobRes.json() as { job: { id: string } };

  return { ol, emp1, emp2, empUnassigned, custUser, otherCustUser, job };
}
