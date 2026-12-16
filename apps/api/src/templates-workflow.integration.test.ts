import { deflateRawSync } from 'node:zlib';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Pool } from 'pg';
import { createDbPool, resetTestSchema, runMigrations } from '@checklist/db';
import { InMemoryStorageProvider } from '@checklist/storage';
import { buildServer, type BuiltServer } from './server.js';
import {
  loadTestDatabaseUrl,
  MockTranslationProvider,
  MutableClock,
  seedTenantAndLogin,
} from './test-helpers.js';

const TPL_API_SCHEMA = 'checklist_tpl_api_test';

function createSimpleDocx(text: string): Buffer {
  const xml = `<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>${text}</w:t></w:r></w:p></w:body></w:document>`;
  const nameBuf = Buffer.from('word/document.xml', 'utf8');
  const raw = Buffer.from(xml, 'utf8');
  const data = deflateRawSync(raw);
  const lfh = Buffer.alloc(30);
  lfh.writeUInt32LE(0x04034b50, 0);
  lfh.writeUInt16LE(8, 8);
  lfh.writeUInt32LE(data.length, 18);
  lfh.writeUInt32LE(raw.length, 22);
  lfh.writeUInt16LE(nameBuf.length, 26);

  const cd = Buffer.alloc(46);
  cd.writeUInt32LE(0x02014b50, 0);
  cd.writeUInt16LE(8, 10);
  cd.writeUInt32LE(data.length, 20);
  cd.writeUInt32LE(raw.length, 24);
  cd.writeUInt16LE(nameBuf.length, 28);

  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(1, 8);
  eocd.writeUInt16LE(1, 10);
  eocd.writeUInt32LE(cd.length + nameBuf.length, 12);
  eocd.writeUInt32LE(lfh.length + nameBuf.length + data.length, 16);
  return Buffer.concat([lfh, nameBuf, data, cd, nameBuf, eocd]);
}

function buildMultipart(filename: string, content: Buffer, fields: Record<string, string> = {}) {
  const boundary = '----ChecklistTestBoundary7d9';
  const chunks: Buffer[] = [];
  for (const [key, value] of Object.entries(fields)) {
    chunks.push(
      Buffer.from(
        `--${boundary}\r\nContent-Disposition: form-data; name="${key}"\r\n\r\n${value}\r\n`,
        'utf8',
      ),
    );
  }
  chunks.push(
    Buffer.from(
      `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${filename}"\r\nContent-Type: application/octet-stream\r\n\r\n`,
      'utf8',
    ),
    content,
    Buffer.from(`\r\n--${boundary}--\r\n`, 'utf8'),
  );
  return {
    headers: { 'content-type': `multipart/form-data; boundary=${boundary}` },
    payload: Buffer.concat(chunks),
  };
}

describe('@checklist/api template import, multi-job-type, and base checklist workflow', () => {
  let pool: Pool;
  let server: BuiltServer;
  let llm: MockTranslationProvider;

  const authed = (
    token: string,
    method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE',
    url: string,
    payload?: Record<string, unknown>,
  ) =>
    server.app.inject({
      method,
      url,
      headers: { authorization: `Bearer ${token}` },
      ...(payload ? { payload } : {}),
    });

  beforeAll(async () => {
    pool = createDbPool({ connectionString: loadTestDatabaseUrl(), schema: TPL_API_SCHEMA });
    await resetTestSchema(pool, TPL_API_SCHEMA);
    await runMigrations(pool, TPL_API_SCHEMA);

    llm = new MockTranslationProvider();
    server = await buildServer({
      pool,
      clock: new MutableClock('2026-04-01T08:00:00.000Z'),
      translationProvider: llm,
      storageProvider: new InMemoryStorageProvider(),
      logger: false,
      templateDocumentParser: async (_buffer, filename, opts) => {
        if (filename.endsWith('.bad')) {
          throw new Error('Unsupported template file extension ".bad"');
        }
        return {
          extractedFormat: filename.endsWith('.docx') ? 'docx' : 'json',
          draft: {
            version: 1,
            templateName: opts.templateName ?? 'Hemstädning Bas',
            defaultSourceLanguage: opts.defaultSourceLanguage ?? 'sv',
            jobTypeCodes: opts.availableJobTypes?.slice(0, 2).map((j) => j.code) ?? [],
            items: [
              { itemKey: 'kok_diskho', sectionName: 'Kök', sourceLanguage: 'sv', sourceText: 'Rengör diskho', sortOrder: 1 },
              { itemKey: 'badrum_spegel', sectionName: 'Badrum', sourceLanguage: 'sv', sourceText: 'Putsa spegel', sortOrder: 2 },
            ],
          },
        };
      },
    });
  });

  afterAll(async () => {
    await server.close();
    await pool.end();
  });

  it('enforces RBAC, parses documents, links multiple job types, resolves base checklists, and translates sections', async () => {
    const ol = await seedTenantAndLogin(server, 'tpl-wf', 'ol_wf', 'ops_lead');
    const emp = await seedTenantAndLogin(server, 'tpl-wf', 'emp_wf', 'employee');

    const jtHome = ((await authed(ol.accessToken, 'POST', '/api/v1/job-types', { code: 'HOME', name: 'Hemstädning' })).json() as { jobType: { id: string } }).jobType;
    const jtDeep = ((await authed(ol.accessToken, 'POST', '/api/v1/job-types', { code: 'DEEP', name: 'Storstädning' })).json() as { jobType: { id: string } }).jobType;

    // Fail-closed RBAC: employee cannot parse or import
    const mpForbidden = buildMultipart('test.docx', createSimpleDocx('Kök'));
    const empParseRes = await server.app.inject({
      method: 'POST',
      url: '/api/v1/templates/parse-document',
      headers: { authorization: `Bearer ${emp.accessToken}`, ...mpForbidden.headers },
      payload: mpForbidden.payload,
    });
    expect(empParseRes.statusCode).toBe(403);

    // O-L uploads .docx for LLM parsing
    const mpOk = buildMultipart('hem.docx', createSimpleDocx('Kök: Rengör diskho'), {
      templateName: 'Hem & Stor Bas',
      defaultSourceLanguage: 'sv',
    });
    const parseRes = await server.app.inject({
      method: 'POST',
      url: '/api/v1/templates/parse-document',
      headers: { authorization: `Bearer ${ol.accessToken}`, ...mpOk.headers },
      payload: mpOk.payload,
    });
    expect(parseRes.statusCode).toBe(200);
    const parseBody = parseRes.json() as {
      extractedFormat: string;
      suggestedJobTypeIds: string[];
      draft: { templateName: string; items: Array<{ sectionName?: string }> };
    };
    expect(parseBody.extractedFormat).toBe('docx');
    expect(parseBody.suggestedJobTypeIds).toEqual([jtHome.id, jtDeep.id]);
    expect(parseBody.draft.items[0]?.sectionName).toBe('Kök');

    // Import associated with both HOME and DEEP as default
    const importRes = await authed(ol.accessToken, 'POST', '/api/v1/templates/import', {
      payload: {
        version: 1,
        templateName: 'Hem & Stor Bas',
        defaultSourceLanguage: 'sv',
        jobTypeLinks: [
          { jobTypeId: jtHome.id, isDefault: true },
          { jobTypeId: jtDeep.id, isDefault: true },
        ],
        items: [
          { itemKey: 'kok_diskho', sectionName: 'Kök', sourceLanguage: 'sv', sourceText: 'Rengör diskho', sortOrder: 1 },
          { itemKey: 'badrum_spegel', sectionName: 'Badrum', sourceLanguage: 'sv', sourceText: 'Putsa spegel', sortOrder: 2 },
        ],
      },
    });
    expect(importRes.statusCode).toBe(201);
    const tpl1 = (importRes.json() as { template: { id: string } }).template;

    // Create alternative template (not default)
    const altRes = await authed(ol.accessToken, 'POST', '/api/v1/templates', {
      name: 'Special Hem Checklist',
      defaultSourceLanguage: 'sv',
      jobTypeLinks: [{ jobTypeId: jtHome.id, isDefault: false }],
      items: [
        { itemKey: 'hall_golv', sectionName: 'Hall', sourceLanguage: 'sv', sourceText: 'Torka hallgolv', sortOrder: 1 },
        { itemKey: 'kok_spis', sectionName: 'Kök', sourceLanguage: 'sv', sourceText: 'Rengör spis', sortOrder: 2 },
      ],
    });
    expect(altRes.statusCode).toBe(201);
    const tplAlt = (altRes.json() as { template: { id: string }; items: Array<{ id: string }> }).template;
    const altItems = (altRes.json() as { items: Array<{ id: string }> }).items;

    // New customer with defaultJobTypeId=HOME auto-gets tpl1 as baseTemplateId
    const custRes = await authed(ol.accessToken, 'POST', '/api/v1/customers', {
      name: 'Svensson Villa',
      defaultJobTypeId: jtHome.id,
      defaultSiteName: 'Huvudbyggnad',
    });
    expect(custRes.statusCode).toBe(201);
    const { customer, site } = custRes.json() as {
      customer: { id: string; baseTemplateId: string | null };
      site: { id: string };
    };
    expect(customer.baseTemplateId).toBe(tpl1.id);

    // Switch customer's baseTemplateId to tplAlt
    const patchCust = await authed(ol.accessToken, 'PATCH', `/api/v1/customers/${customer.id}`, {
      baseTemplateId: tplAlt.id,
    });
    expect(patchCust.statusCode).toBe(200);
    expect((patchCust.json() as { customer: { baseTemplateId: string } }).customer.baseTemplateId).toBe(tplAlt.id);

    // Customize site checklist: subtract hall_golv, add custom Badrum item and edit it
    await authed(ol.accessToken, 'POST', '/api/v1/site-overrides', {
      siteId: site.id,
      templateId: tplAlt.id,
      overrideType: 'subtract',
      targetTemplateItemId: altItems[0]!.id,
    });
    const addOvRes = await authed(ol.accessToken, 'POST', '/api/v1/site-overrides', {
      siteId: site.id,
      templateId: tplAlt.id,
      overrideType: 'add',
      sectionName: 'Badrum',
      sourceLanguage: 'sv',
      sourceText: 'Avkalka dusch',
      sortOrder: 30,
    });
    expect(addOvRes.statusCode).toBe(201);
    const addOv = (addOvRes.json() as { override: { id: string } }).override;

    await authed(ol.accessToken, 'PATCH', `/api/v1/site-overrides/${addOv.id}`, {
      sourceText: 'Avkalka duschvägg',
    });

    const previewRes = await authed(ol.accessToken, 'GET', `/api/v1/sites/${site.id}/resolved-checklist`);
    expect(previewRes.statusCode).toBe(200);
    const previewBody = previewRes.json() as {
      templateSource: string;
      effectiveTemplate: { id: string };
      resolvedItems: Array<{ sectionName: string | null; sourceText: string }>;
    };
    expect(previewBody.templateSource).toBe('customer_base');
    expect(previewBody.effectiveTemplate.id).toBe(tplAlt.id);
    expect(previewBody.resolvedItems.map((i) => i.sourceText)).toEqual(['Rengör spis', 'Avkalka duschvägg']);

    // Dispatch job using customer's default job type (HOME) -> inherits tplAlt + site overrides
    const job1Res = await authed(ol.accessToken, 'POST', '/api/v1/jobs', {
      siteId: site.id,
      scheduledDate: '2026-04-02',
      employeeUserIds: [emp.userId],
    });
    expect(job1Res.statusCode).toBe(201);
    const job1 = (job1Res.json() as { job: { id: string } }).job;

    const detail1 = await authed(emp.accessToken, 'GET', `/api/v1/jobs/${job1.id}?lang=en`);
    expect(detail1.statusCode).toBe(200);
    const d1Body = detail1.json() as {
      job: {
        items: Array<{
          sectionName: string | null;
          translatedSectionName: string | null;
          translatedText: string;
        }>;
      };
    };
    expect(d1Body.job.items).toHaveLength(2);
    expect(d1Body.job.items[0]).toMatchObject({
      sectionName: 'Kök',
      translatedSectionName: '[en] Kök',
      translatedText: '[en] Rengör spis',
    });
    expect(d1Body.job.items[1]).toMatchObject({
      sectionName: 'Badrum',
      translatedSectionName: '[en] Badrum',
      translatedText: '[en] Avkalka duschvägg',
    });

    // Dispatch job for DEEP job type -> uses DEEP's default template (tpl1), NOT customer's HOME base
    const job2Res = await authed(ol.accessToken, 'POST', '/api/v1/jobs', {
      siteId: site.id,
      jobTypeId: jtDeep.id,
      scheduledDate: '2026-04-03',
      employeeUserIds: [emp.userId],
    });
    const job2 = (job2Res.json() as { job: { id: string } }).job;
    const detail2 = await authed(emp.accessToken, 'GET', `/api/v1/jobs/${job2.id}?lang=sv`);
    expect((detail2.json() as { job: { items: Array<{ itemKey: string }> } }).job.items.map((i) => i.itemKey)).toEqual([
      'kok_diskho',
      'badrum_spegel',
    ]);
  });
});
