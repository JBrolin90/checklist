import { z } from 'zod';

export const TEMPLATE_LANGUAGES = ['en', 'sv', 'es'] as const;

export const templateLanguageSchema = z.enum(TEMPLATE_LANGUAGES);

export type TemplateLanguage = z.infer<typeof templateLanguageSchema>;

export const canonicalItemKeySchema = z
  .string()
  .trim()
  .min(2)
  .max(80)
  .regex(/^[a-z0-9]+(?:[_-][a-z0-9]+)*$/, {
    message: 'itemKey must be a lowercase snake_case or slug (2-80 chars)',
  });

export const canonicalTemplateItemSchema = z.object({
  itemKey: canonicalItemKeySchema,
  sectionName: z.string().trim().min(1).max(120).nullable().optional(),
  sourceLanguage: templateLanguageSchema,
  sourceText: z.string().trim().min(1).max(500),
  instructions: z.string().trim().max(1000).nullable().optional(),
  prerequisites: z.string().trim().max(1000).nullable().optional(),
  frequencyType: z
    .enum(['every_visit', 'every_n_visits', 'calendar', 'as_needed', 'addon'])
    .optional(),
  cadenceInterval: z.number().int().min(1).max(365).nullable().optional(),
  cadenceOffset: z.number().int().min(0).max(364).nullable().optional(),
  calendarUnit: z.enum(['monthly', 'quarterly', 'biannual', 'annual']).nullable().optional(),
  estimatedMinutes: z.number().int().min(0).max(1440).optional(),
  sortOrder: z.number().int().min(0).max(100_000),
});

export const canonicalTemplateImportSchema = z
  .object({
    version: z.literal(1),
    jobTypeCode: z.string().trim().min(1).max(100).optional(),
    jobTypeId: z.string().trim().min(1).max(100).optional(),
    jobTypeCodes: z.array(z.string().trim().min(1).max(100)).optional(),
    templateName: z.string().trim().min(1).max(200),
    defaultSourceLanguage: templateLanguageSchema,
    items: z.array(canonicalTemplateItemSchema).min(1).max(500),
  })
  .superRefine((data, ctx) => {
    const seen = new Set<string>();
    for (let i = 0; i < data.items.length; i++) {
      const item = data.items[i];
      if (!item) continue;
      if (seen.has(item.itemKey)) {
        ctx.addIssue({
          code: 'custom',
          path: ['items', i, 'itemKey'],
          message: `Duplicate itemKey "${item.itemKey}"`,
        });
      }
      seen.add(item.itemKey);
    }
  });

export type CanonicalTemplateItem = z.infer<typeof canonicalTemplateItemSchema>;
export type CanonicalTemplateImport = z.infer<typeof canonicalTemplateImportSchema>;
