import {
  extractDocumentText,
  extractDocumentTextFromBuffer,
  type ExtractedDocument,
} from './extractors.js';
import {
  convertRawTemplateWithLlm,
  type LlmTemplateParserOptions,
} from './llm-parser.js';
import {
  canonicalTemplateImportSchema,
  type CanonicalTemplateImport,
} from './schema.js';

export type LoadOrConvertTemplateOptions = Partial<LlmTemplateParserOptions>;

async function resolveExtractedDocument(
  extracted: ExtractedDocument,
  label: string,
  options: LoadOrConvertTemplateOptions,
): Promise<CanonicalTemplateImport> {
  if (extracted.kind === 'canonical_json') {
    let parsed: unknown;
    try {
      parsed = JSON.parse(extracted.rawText);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      throw new Error(`Invalid JSON in "${label}": ${message}`);
    }
    return canonicalTemplateImportSchema.parse(parsed);
  }

  if (!options.baseUrl || !options.model) {
    throw new Error(
      `LLM options "baseUrl" and "model" are required to convert ${extracted.format} file "${label}".`,
    );
  }

  return convertRawTemplateWithLlm(extracted.rawText, {
    ...options,
    baseUrl: options.baseUrl,
    model: options.model,
  });
}

export async function loadOrConvertTemplate(
  filePath: string,
  options: LoadOrConvertTemplateOptions = {},
): Promise<CanonicalTemplateImport> {
  const extracted = await extractDocumentText(filePath);
  return resolveExtractedDocument(extracted, filePath, options);
}

export async function parseTemplateBuffer(
  buffer: Buffer,
  filename: string,
  options: LoadOrConvertTemplateOptions = {},
): Promise<{ extractedFormat: string; draft: CanonicalTemplateImport }> {
  const extracted = await extractDocumentTextFromBuffer(buffer, filename);
  const draft = await resolveExtractedDocument(extracted, filename, options);
  return {
    extractedFormat: extracted.kind === 'canonical_json' ? 'json' : extracted.format,
    draft,
  };
}
