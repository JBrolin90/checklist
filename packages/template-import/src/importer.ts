import { extractDocumentText } from './extractors.js';
import {
  convertRawTemplateWithLlm,
  type LlmTemplateParserOptions,
} from './llm-parser.js';
import {
  canonicalTemplateImportSchema,
  type CanonicalTemplateImport,
} from './schema.js';

export type LoadOrConvertTemplateOptions = Partial<LlmTemplateParserOptions>;

export async function loadOrConvertTemplate(
  filePath: string,
  options: LoadOrConvertTemplateOptions = {},
): Promise<CanonicalTemplateImport> {
  const extracted = await extractDocumentText(filePath);

  if (extracted.kind === 'canonical_json') {
    let parsed: unknown;
    try {
      parsed = JSON.parse(extracted.rawText);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      throw new Error(`Invalid JSON in "${filePath}": ${message}`);
    }
    return canonicalTemplateImportSchema.parse(parsed);
  }

  if (!options.baseUrl || !options.model) {
    throw new Error(
      `LLM options "baseUrl" and "model" are required to convert ${extracted.format} file "${filePath}".`,
    );
  }

  return convertRawTemplateWithLlm(extracted.rawText, {
    ...options,
    baseUrl: options.baseUrl,
    model: options.model,
  });
}
