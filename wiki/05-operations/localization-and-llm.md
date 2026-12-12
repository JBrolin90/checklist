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
- **PostgreSQL Cache Key:** `(tenant_id, context_type, source_language, target_language, source_text_sha256)` in `translation_cache`, supporting contexts `'checklist_item'`, `'employee_note'`, `'ui_string'`, and `'job_type'`.
- **Single-Request JSON Batching:** Only cache misses (`sourceLanguage !== targetLanguage`) are sent to `${LLM_BASE_URL}/chat/completions`.
- **On-Prem `llama.cpp` / Qwen4 Tuning:** Requests send `chat_template_kwargs: { enable_thinking: false }`, and responses strip any residual `<think>...</think>` blocks and markdown code fences before `JSON.parse`.
- **Graceful Degradation:** If the LLM endpoint is down, slow (`LLM_TIMEOUT_MS`), or returns malformed JSON, the system serves the original `sourceText` with `translated: false` / `degradedKeys`—fieldwork is never blocked.

---

## 3. On-the-Fly Template Import (`@checklist/template-import`)
When importing `.pdf` (`pdftotext -layout`), `.xlsx`/`.xls`/`.csv` (`xlsx`), or `.txt` files:
1. Raw text/rows are extracted locally.
2. `convertRawTemplateWithLlm` converts them into strict `version: 1` Canonical JSON (`itemKey`, `sourceLanguage`, `sourceText`, `sortOrder`).
3. Use `checklist-admin import-template <file> --out canonical.json --dry-run` to inspect and save the canonical JSON before committing it to PostgreSQL.
