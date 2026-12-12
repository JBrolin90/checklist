---
title: Development Environment & Local Lab Services
pillar: development
status: active
updated: 2026-12-12
sources:
  - .env.example
  - package.json
  - scripts/translate-ui.ts
related:
  - codebase-and-packages.md
  - testing-and-quality.md
  - ../05-operations/localization-and-llm.md
---

# Development Environment & Local Lab Services

## 1. Workstation Prerequisites
- **OS:** Fedora Linux (verified on `desk-lap`)
- **Node.js:** `>= 22.0.0` (verified on `v22.23.4`) with `npm` workspaces
- **PDF Extraction:** `/usr/bin/pdftotext` (`poppler-utils`) for PDF template imports
- **Android Native Builds (optional for APK builds):** Temurin JDK 21 in `~/Android/jdk-21` and Android SDK in `~/Android/Sdk` (see [Android Deployment](../04-deployments/android-deployment.md))

---

## 2. Connected Lab Services (Dev Environment)

| Service | Host & Port | Purpose in Dev | Notes |
|---|---|---|---|
| **Dev PostgreSQL** | `192.168.2.9:5432` | Database `checklist`, dev schema `checklist_v2` | Isolated from Incarnation 1 (`public`) and test schemas (`*_test`) |
| **Local `llama.cpp` LLM** | `192.168.2.5:9931/v1` | `Qwen4-35B-Quality` translation & template import | OpenAI-compatible HTTP endpoint |
| **`HEMS_Econ` SQL Server** | `192.168.2.9:1433` | Read-only master data sync source | Docker container `sincera-db` (SQL Server 2022) |

Copy [.env.example](../../.env.example) to `.env` (gitignored, mode `0600`) or configure it interactively via `checklist-admin config db` and `checklist-admin config llm`.

---

## 3. Common Developer Commands

```bash
# Install all workspace dependencies
npm install

# Topological build (packages first, then cli, api, web)
npm run build

# Typecheck all 12 workspaces
npm run typecheck

# Run development servers (separate terminal tabs)
npm run dev:api      # Fastify API with tsx watch on :3001
npm run dev:web      # Vite SPA on :5173 (proxies /api, /health, /ready -> :3001)
npm run dev:mobile   # Expo Metro dev server (if testing in Expo Go)

# Run Sys Admin CLI locally against .env / dev API
npm run cli -- --help

# Generate/update static UI locale JSON from English using the configured LLM
npx tsx scripts/translate-ui.ts sv
```
