export {
  TEMPLATE_LANGUAGES,
  templateLanguageSchema,
  canonicalItemKeySchema,
  canonicalTemplateItemSchema,
  canonicalTemplateImportSchema,
  type TemplateLanguage,
  type CanonicalTemplateItem,
  type CanonicalTemplateImport,
} from './schema.js';

export {
  extractDocumentText,
  extractDocumentTextFromBuffer,
  type RawDocumentFormat,
  type ExtractedDocument,
} from './extractors.js';

export {
  extractDocxTextFromBuffer,
  extractOdfTextFromBuffer,
} from './xml-extractors.js';

export {
  stripThinkingAndFences,
  normalizeItemKey,
  convertRawTemplateWithLlm,
  type FetchLike,
  type LlmTemplateParserOptions,
} from './llm-parser.js';

export {
  loadOrConvertTemplate,
  parseTemplateBuffer,
  type LoadOrConvertTemplateOptions,
} from './importer.js';
