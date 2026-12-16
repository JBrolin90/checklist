---
title: Localization & LLM Translation Pipeline
pillar: operations
status: active
updated: 2026-12-12
sources:
  - packages/shared/src/i18n/index.ts
  - packages/llm/src/openai-provider.ts
  - packages/template-import/src/llm-parser.ts
  - scripts/translate-ui.ts
related:
  - security-and-privacy.md
  - ../03-usage/ops-lead-guide.md
---

# Localization & LLM Translation Pipeline

## 1. Two-Layer Localization Architecture

| Layer | How It Works | Languages in V1 |
|---|---|---|
| **Static App UI** | Authored in English (`packages/shared/src/i18n/en.ts`), translated to `sv.ts` & `es.ts` (regenerable via `npx tsx scripts/translate-ui.ts <locale>`). Defaults to device/browser locale. | `en`, `sv`, `es` (LTR only in V1) |
| **Dynamic Content** | Every template item, site override, **Job Type**, and employee note stores its own `source_language`. Translated at session generation/read time via `@checklist/llm` + PostgreSQL cache. | Any mix of `sv`, `es`, `en` |

---

## 2. Caching, Batching & Qwen4 Safeguards
- **PostgreSQL Cache Key:** `(tenant_id, context_type, source_language, target_language, source_text_sha256)` in `translation_cache`, supporting contexts `'checklist_item'`, `'checklist_section'`, `'employee_note'`, `'ui_string'`, and `'job_type'`.
- **Single-Request JSON Batching:** Only cache misses (`sourceLanguage !== targetLanguage`) are sent to `${LLM_BASE_URL}/chat/completions`.
- **On-Prem `llama.cpp` + OpenRouter Fallback:** Shared transport (`@checklist/llm` `requestChatCompletionWithFallback`) tries the primary endpoint (`LLM_BASE_URL`, sending `chat_template_kwargs: { enable_thinking: false }`) and automatically fails over on HTTP error, timeout, or unparseable JSON to the optional fallback (`LLM_FALLBACK_BASE_URL`, sending `reasoning: { enabled: false }` for `openrouter.ai` with `qwen/qwen4-35b-a3b`) across translation, `@checklist/template-import`, CLI, and `scripts/translate-ui.ts`. Responses strip any residual `<think>...</think>` blocks and markdown code fences before `JSON.parse`.
- **Graceful Degradation:** If both primary and fallback endpoints fail or time out, translation serves the original `sourceText` with `translated: false` / `degradedKeys`—fieldwork is never blocked.

---

## 3. On-the-Fly Template Import (`@checklist/template-import`)
When importing `.pdf` (`pdftotext -layout`), `.docx`/`.odp`/`.odt` (pure-Node ZIP/XML), `.xlsx`/`.xls`/`.csv`/`.ods` (`xlsx`), or `.txt`/`.md` files (via Web UI `POST /api/v1/templates/parse-document` or CLI `import-template`):
1. Raw text/rows are extracted locally (`extractDocumentTextFromBuffer` / `extractDocumentText`).
2. `convertRawTemplateWithLlm` converts them into strict `version: 1` Canonical JSON (`itemKey`, `sectionName`, `sourceLanguage`, `sourceText`, `sortOrder`, optional `jobTypeCodes`), stripping marketing blurbs and customer intake headers.
3. Use the Web preview editor or `checklist-admin import-template <file> --out canonical.json --dry-run` to review before committing to PostgreSQL.
