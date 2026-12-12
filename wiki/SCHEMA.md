---
title: Wiki Schema & Maintenance Protocol
pillar: governance
status: active
updated: 2026-12-12
sources:
  - docs/ARCHITECTURE.md
  - docs/TASKS.md
related:
  - index.md
  - log.md
---

# Wiki Schema & Maintenance Protocol (OKF + LLM-Wiki)

This directory (`wiki/`) is the **living synthesized knowledge base** for the Checklist Management System V2. It merges the **Open Knowledge Framework (OKF)** pillar taxonomy (`01-overview/` through `06-reference/`, canonical frontmatter, Q&A, glossary) with the **LLM-Wiki** pattern (`index.md`, `SCHEMA.md`, append-only `log.md`).

---

## 1. Pillar Taxonomy

| Folder | Pillar | Scope |
|---|---|---|
| `01-overview/` | Strategy & Decisions | Vision, Incarnation 1 harvest, roadmap, Architecture Decision Records (ADRs) |
| `02-development/` | Engineering | Local dev setup, monorepo package map, coding guardrails (`< 300` lines), test suites |
| `03-usage/` | User & Operator Guides | Role-specific workflows for Employee, Customer, Operation Lead, and Sys Admin |
| `04-deployments/` | Platform Delivery | Production mini PC (Fedora 45), Web SPA, Android APK/AAB, and iOS TestFlight/Store |
| `05-operations/` | Runtime & Reliability | Security/privacy controls, localization & LLM translation pipeline, troubleshooting |
| `06-reference/` | Quick Reference | Structured Q&A / FAQ and canonical domain glossary |

---

## 2. Page Contract (Mandatory YAML Frontmatter)

Every markdown page under `wiki/` (except raw append logs if extended) MUST begin with YAML frontmatter:

```yaml
---
title: Clear Human-Readable Title
pillar: overview | development | usage | deployments | operations | reference | governance | root
status: active | draft | superseded
updated: YYYY-MM-DD
sources:
  - relative/repo/path/or/commit
related:
  - relative/wiki/page.md
---
```

### Authoring Rules for AI Agents & Humans
1. **Truthfulness Over Speculation:** Every file path, route, CLI flag, env var, IP, and test count cited in a wiki page MUST be verified against current files in the repository or observed tool output.
2. **Concise Cross-Linked Pages:** Keep each page focused on one topic; link to [index.md](index.md) and related pages via valid **relative markdown links** instead of duplicating huge blocks of content.
3. **Mermaid Diagrams:** Prefer `flowchart`, `sequenceDiagram`, and `stateDiagram-v2` to visualize topologies, lifecycles, and dependency graphs.
4. **Canonical Source Hierarchy:**
   - **Code & Migrations (`packages/*`, `apps/*`)** are the ground truth for implemented behavior.
   - **Specs (`docs/PRD.md`, `docs/ARCHITECTURE.md`, `docs/TASKS.md`, `docs/sysadmin-guide.md`)** define contracts and long-term plans.
   - **Wiki (`wiki/*`)** synthesizes *how everything fits together*, operational runbooks, cross-platform deployment recipes, and Q&A.

---

## 3. Maintenance Workflow (Ingest → Update → Log → Verify)

Whenever a significant feature, schema migration, deployment change, or bug fix lands:

1. **Ingest:** Read the changed files/commits and affected `docs/*`.
2. **Update Affected Pages:** Update the corresponding pillar page(s) and refresh `updated: YYYY-MM-DD` in frontmatter. If a new page is added, register it in [index.md](index.md).
3. **Append to `log.md`:** Add a dated entry at the bottom of [log.md](log.md) (never rewrite history—append only).
4. **Verify Links:** Ensure every relative markdown link in `wiki/` resolves to an existing file on disk before committing.
