/**
 * LLM-assisted Static UI Translation Utility (Task T4.2).
 * Translates canonical English UI strings (`packages/shared/src/i18n/en.ts`)
 * into any target locale via `@checklist/llm` (OpenAI-compatible / llama.cpp).
 *
 * Usage: npx tsx scripts/translate-ui.ts <targetLocale> [outputFile]
 */
import fs from 'node:fs';
import { OpenAiCompatibleTranslationProvider } from '../packages/llm/dist/index.js';
import { enMessages } from '../packages/shared/dist/index.js';

async function main(): Promise<void> {
  const targetLocale = process.argv[2];
  if (!targetLocale) {
    console.error('Usage: npx tsx scripts/translate-ui.ts <targetLocale> [outputJsonPath]');
    process.exit(1);
  }

  const fbBaseUrl = process.env.LLM_FALLBACK_BASE_URL?.trim();
  const fbModel = process.env.LLM_FALLBACK_MODEL?.trim();

  const provider = new OpenAiCompatibleTranslationProvider({
    baseUrl: process.env.LLM_BASE_URL ?? 'http://192.168.2.5:9931/v1',
    apiKey: process.env.LLM_API_KEY,
    model: process.env.LLM_MODEL ?? 'Qwen4-35B-Quality',
    timeoutMs: Number(process.env.LLM_TIMEOUT_MS ?? 60_000),
    ...(fbBaseUrl && fbModel
      ? {
          fallback: {
            baseUrl: fbBaseUrl,
            apiKey: process.env.LLM_FALLBACK_API_KEY,
            model: fbModel,
            timeoutMs: Number(process.env.LLM_FALLBACK_TIMEOUT_MS ?? 60_000),
          },
        }
      : {}),
  });

  const entries = Object.entries(enMessages);
  const translated: Record<string, string> = {};
  const batchSize = 25;

  for (let i = 0; i < entries.length; i += batchSize) {
    const slice = entries.slice(i, i + batchSize);
    const result = await provider.translateBatch(
      slice.map(([key, text]) => ({ key, text, sourceLanguage: 'en' })),
      targetLocale,
      'ui_string',
    );
    Object.assign(translated, result.translations);
    if (result.degradedKeys.length > 0) {
      console.warn(`Degraded keys in batch ${i}:`, result.degradedKeys);
    }
  }

  const output = JSON.stringify(translated, null, 2);
  const outPath = process.argv[3];
  if (outPath) {
    fs.writeFileSync(outPath, `${output}\n`, 'utf8');
    console.log(`Wrote ${Object.keys(translated).length} translated keys to ${outPath}`);
  } else {
    console.log(output);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
