import { describe, expect, it } from 'vitest';
import {
  activateAccountRequestSchema,
  inviteUserRequestSchema,
  otpSchema,
  userSummarySchema,
} from './schemas/auth.js';
import {
  clockStartRequestSchema,
  createJobNoteRequestSchema,
  createJobRequestSchema,
  signOffJobRequestSchema,
  toggleChecklistItemRequestSchema,
} from './schemas/jobs.js';
import {
  createCustomerRequestSchema,
  createJobTypeRequestSchema,
  createSiteRequestSchema,
  triggerSyncRequestSchema,
  updateCustomerRequestSchema,
  updateSiteRequestSchema,
} from './schemas/master-data.js';
import {
  createSiteOverrideRequestSchema,
  createTemplateRequestSchema,
  templateImportPayloadSchema,
  templateImportRequestSchema,
} from './schemas/templates.js';
import { TRANSLATION_CONTEXTS } from './types.js';

const UUID_1 = '11111111-1111-4111-8111-111111111111';
const UUID_2 = '22222222-2222-4222-8222-222222222222';
const UUID_3 = '33333333-3333-4333-8333-333333333333';

describe('auth schemas', () => {
  it('normalizes and validates oral OTP activation payload', () => {
    const parsed = activateAccountRequestSchema.parse({
      username: 'maria.lopez',
      otp: 'ab23-cd45',
      newPassword: 'StrongPassword123!',
      preferredLanguage: 'es',
    });
    expect(parsed.otp).toBe('AB23CD45');
    expect(otpSchema.safeParse('00OO11II').success).toBe(false);
  });

  it('requires customerId when inviting a customer role user', () => {
    const fail = inviteUserRequestSchema.safeParse({
      username: 'acme.contact',
      displayName: 'ACME Contact',
      role: 'customer',
    });
    expect(fail.success).toBe(false);

    const ok = inviteUserRequestSchema.safeParse({
      username: 'acme.contact',
      displayName: 'ACME Contact',
      givenName: 'Anna',
      familyName: 'Lind',
      role: 'customer',
      customerId: UUID_1,
    });
    expect(ok.success).toBe(true);
    if (ok.success) {
      expect(ok.data.givenName).toBe('Anna');
      expect(ok.data.familyName).toBe('Lind');
    }

    const summary = userSummarySchema.parse({
      id: UUID_1,
      tenantId: UUID_2,
      username: 'anna.lind',
      displayName: 'Anna Lind',
      givenName: 'Anna',
      familyName: 'Lind',
      role: 'employee',
      roles: ['employee'],
      customerId: null,
      preferredLanguage: 'sv',
      isActive: true,
    });
    expect(summary.givenName).toBe('Anna');
    expect(summary.familyName).toBe('Lind');
  });
});

describe('master-data & template schemas', () => {
  it('validates customer, site, and sync payloads with defaults', () => {
    expect(createCustomerRequestSchema.parse({ name: 'Nordic Office AB' })).toEqual({
      name: 'Nordic Office AB',
      defaultRequiresSignoff: false,
    });
    expect(
      createSiteRequestSchema.safeParse({ customerId: UUID_1, name: 'HQ Floor 3' }).success,
    ).toBe(true);
    expect(triggerSyncRequestSchema.parse({})).toEqual({ dryRun: false });

    const customerWithNames = createCustomerRequestSchema.parse({
      name: 'Anna Lind',
      givenName: 'Anna',
      familyName: 'Lind',
      defaultJobTypeId: UUID_2,
    });
    expect(customerWithNames.givenName).toBe('Anna');
    expect(customerWithNames.familyName).toBe('Lind');
    expect(customerWithNames.defaultJobTypeId).toBe(UUID_2);

    expect(
      updateCustomerRequestSchema.parse({
        givenName: 'Erik',
        familyName: 'Berg',
        defaultJobTypeId: null,
      }),
    ).toEqual({ givenName: 'Erik', familyName: 'Berg', defaultJobTypeId: null });

    expect(
      createSiteRequestSchema.parse({
        customerId: UUID_1,
        name: 'Villa 1',
        defaultJobTypeId: UUID_2,
      }).defaultJobTypeId,
    ).toBe(UUID_2);
    expect(updateSiteRequestSchema.parse({ defaultJobTypeId: UUID_3 }).defaultJobTypeId).toBe(
      UUID_3,
    );

    expect(
      createJobTypeRequestSchema.parse({ code: 'office_clean', name: 'Kontorsstädning' })
        .sourceLanguage,
    ).toBe('sv');
    expect(
      createJobTypeRequestSchema.parse({
        code: 'window_clean',
        name: 'Window Cleaning',
        sourceLanguage: 'en',
      }).sourceLanguage,
    ).toBe('en');
    expect(TRANSLATION_CONTEXTS).toContain('job_type');
    expect(TRANSLATION_CONTEXTS).toContain('checklist_section');
  });

  it('validates templates and discriminated add/subtract site overrides', () => {
    const tpl = createTemplateRequestSchema.safeParse({
      jobTypeId: UUID_1,
      name: 'Standard Office Cleaning',
      items: [
        { itemKey: 'vacuum', sourceLanguage: 'sv', sourceText: 'Dammsug', sortOrder: 10 },
      ],
    });
    expect(tpl.success).toBe(true);

    const addOk = createSiteOverrideRequestSchema.safeParse({
      siteId: UUID_1,
      templateId: UUID_2,
      overrideType: 'add',
      sourceLanguage: 'es',
      sourceText: 'Limpiar ventanas interiores',
      cadenceInterval: 2,
      cadenceOffset: 1,
    });
    expect(addOk.success).toBe(true);

    const subOk = createSiteOverrideRequestSchema.safeParse({
      siteId: UUID_1,
      templateId: UUID_2,
      overrideType: 'subtract',
      targetTemplateItemId: UUID_3,
    });
    expect(subOk.success).toBe(true);

    const badCadence = createSiteOverrideRequestSchema.safeParse({
      siteId: UUID_1,
      templateId: UUID_2,
      overrideType: 'subtract',
      targetTemplateItemId: UUID_3,
      cadenceInterval: 2,
      cadenceOffset: 2,
    });
    expect(badCadence.success).toBe(false);
  });

  it('validates template import payload and request schemas', () => {
    const validByCode = templateImportRequestSchema.parse({
      payload: {
        version: 1,
        jobTypeCode: 'office_clean',
        templateName: 'Standard Kontor',
        defaultSourceLanguage: 'sv',
        items: [{ itemKey: 'vacuum', sourceLanguage: 'sv', sourceText: 'Dammsug', sortOrder: 10 }],
      },
    });
    expect(validByCode.dryRun).toBe(false);
    expect(validByCode.payload.jobTypeCode).toBe('office_clean');

    expect(
      templateImportPayloadSchema.safeParse({
        version: 1,
        jobTypeId: UUID_1,
        templateName: 'By ID',
        defaultSourceLanguage: 'en',
        items: [{ itemKey: 'mop', sourceLanguage: 'en', sourceText: 'Mop floors', sortOrder: 20 }],
      }).success,
    ).toBe(true);

    expect(
      templateImportPayloadSchema.safeParse({
        version: 1,
        templateName: 'Standalone Multi-Room',
        defaultSourceLanguage: 'sv',
        items: [{ itemKey: 'k1', sectionName: 'Kök', sourceLanguage: 'sv', sourceText: 'Torka', sortOrder: 1 }],
      }).success,
    ).toBe(true);

    expect(
      templateImportPayloadSchema.safeParse({
        version: 1,
        jobTypeCodes: ['HOME', 'DEEP'],
        templateName: 'Multi Job Type',
        defaultSourceLanguage: 'sv',
        items: [{ itemKey: 'k1', sourceLanguage: 'sv', sourceText: 'Torka', sortOrder: 1 }],
      }).success,
    ).toBe(true);

    expect(
      templateImportPayloadSchema.safeParse({
        version: 2,
        jobTypeCode: 'office_clean',
        templateName: 'Bad version',
        defaultSourceLanguage: 'sv',
        items: [{ itemKey: 'k1', sourceLanguage: 'sv', sourceText: 'Torka', sortOrder: 1 }],
      }).success,
    ).toBe(false);

    expect(
      templateImportPayloadSchema.safeParse({
        version: 1,
        jobTypeCode: 'office_clean',
        templateName: 'Empty items',
        defaultSourceLanguage: 'sv',
        items: [],
      }).success,
    ).toBe(false);
  });
});

describe('job schemas', () => {
  it('validates job dispatch, item toggle, notes, time tracking, and sign-off', () => {
    expect(
      createJobRequestSchema.safeParse({
        siteId: UUID_1,
        jobTypeId: UUID_2,
        scheduledDate: '2026-05-12',
        employeeUserIds: [UUID_3],
      }).success,
    ).toBe(true);

    expect(
      createJobRequestSchema.safeParse({
        siteId: UUID_1,
        scheduledDate: '2026-05-12',
        employeeUserIds: [UUID_3],
      }).success,
    ).toBe(true);

    expect(
      createJobRequestSchema.safeParse({
        siteId: UUID_1,
        jobTypeId: UUID_2,
        scheduledDate: '12/05/2026',
        employeeUserIds: [],
      }).success,
    ).toBe(false);

    expect(
      toggleChecklistItemRequestSchema.parse({ isCompleted: true, expectedVersion: 2 }),
    ).toEqual({ isCompleted: true, expectedVersion: 2 });

    expect(
      createJobNoteRequestSchema.safeParse({
        sourceLanguage: 'es',
        originalText: 'Falta jabón en el baño 2',
      }).success,
    ).toBe(true);

    expect(
      clockStartRequestSchema.parse({
        metadata: {
          source: 'gps_geofence',
          location: { latitude: 59.3293, longitude: 18.0686, accuracyMeters: 12 },
        },
      }).metadata.source,
    ).toBe('gps_geofence');

    expect(signOffJobRequestSchema.safeParse({ comment: 'Looks great!' }).success).toBe(true);
  });
});
