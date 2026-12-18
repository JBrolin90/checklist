---
title: Checklist Management System V2 — LLM Wiki Index
pillar: root
status: active
updated: 2026-12-18
sources:
  - Prompt1.md
  - docs/PRD.md
  - docs/ARCHITECTURE.md
  - docs/TASKS.md
  - docs/sysadmin-guide.md
  - deploy/README.md
related:
  - SCHEMA.md
  - log.md
---

# Checklist Management System V2 — LLM Wiki

Living, OKF-structured knowledge base for **Checklist Management System V2**—covering product vision, architecture decisions, TypeScript monorepo development, role-based usage, deployments across Linux, Web, Android, and iOS, security/LLM operations, troubleshooting, and Q&A.

---

## Knowledge Map

```mermaid
flowchart LR
    Index["wiki/index.md (Entry)"] --> P1["01 Overview & ADRs"]
    Index --> P2["02 Development & Testing"]
    Index --> P3["03 Role Usage Guides"]
    Index --> P4["04 All-Platform Deployments"]
    Index --> P5["05 Operations & Runbooks"]
    Index --> P6["06 Reference, Q&A & Glossary"]
    Index -. governed by .-> Schema["SCHEMA.md"]
    Index -. history .-> Log["log.md"]
```

---

## Raw Sources & Canonical Project Docs

| Document | Role | Link |
|---|---|---|
| **Original Kickoff Prompt** | Founding vision & constraints | [Prompt1.md](../Prompt1.md) |
| **Product Requirements (PRD)** | Functional & non-functional requirements (`FR-1`..`FR-10`) | [docs/PRD.md](../docs/PRD.md) |
| **Software Architecture** | Modular monolith, Ports & Adapters, PostgreSQL ER, sequences | [docs/ARCHITECTURE.md](../docs/ARCHITECTURE.md) |
| **AI Agent Tasks & Gates** | Role ownership, quality gates, phased plan | [docs/TASKS.md](../docs/TASKS.md) |
| **Sys Admin Guide** | Step-by-step setup, CLI config, Fedora mini PC operations | [docs/sysadmin-guide.md](../docs/sysadmin-guide.md) |
| **Deploy Templates** | Native `systemd` units, Caddyfile, DDNS timer | [deploy/README.md](../deploy/README.md) |
| **Future Project Templates** | Reusable PRD / Architecture / Tasks templates | [docs/templates/README.md](../docs/templates/README.md) |

---

## Wiki Pillars & Pages

### Governance & History
| Page | Summary | Link |
|---|---|---|
| **Wiki Schema** | OKF + Karpathy LLM-Wiki maintenance protocol for agents & humans | [SCHEMA.md](SCHEMA.md) |
| **Changelog** | Append-only chronological ledger of milestones & commits | [log.md](log.md) |

### Pillar 1 — Overview & Architecture Decisions (`01-overview/`)
| Page | Summary | Link |
|---|---|---|
| **Vision & Roadmap** | Four roles, Incarnation 1 harvest, V1 scope, unified PostgreSQL ERP path | [vision-and-roadmap.md](01-overview/vision-and-roadmap.md) |
| **Architecture Decisions (ADRs)** | ADR-001 through ADR-012 locking stack, security, i18n, and hosting | [decisions-adr.md](01-overview/decisions-adr.md) |

### Pillar 2 — Development (`02-development/`)
| Page | Summary | Link |
|---|---|---|
| **Dev Environment** | Fedora workstation setup, `.env`, hosted `192.168.2.9` `systemd` + Caddy dev server (`checklist_v2`), local `llama.cpp`, `HEMS_Econ` | [dev-environment.md](02-development/dev-environment.md) |
| **Codebase & Packages** | 8 extractable `packages/*`, 4 `apps/*`, `< 300`-line rule, AI role ownership | [codebase-and-packages.md](02-development/codebase-and-packages.md) |
| **Testing & Quality** | Unit suites, isolated PG test schemas, live CLI-to-API tests, purity guards | [testing-and-quality.md](02-development/testing-and-quality.md) |

### Pillar 3 — Usage by Role (`03-usage/`)
| Page | Summary | Link |
|---|---|---|
| **Employee Guide** | Oral OTP activation, shift pre-fetch, SSE peer sync, notes, sandboxed JPEG photos | [employee-guide.md](03-usage/employee-guide.md) |
| **Customer Guide** | Live tracking (20s refresh + timestamp), translated notes toggle, conditional sign-off | [customer-guide.md](03-usage/customer-guide.md) |
| **Operation Lead Guide** | Sites 1:N, default job types, per-item language templates, PDF/Excel import, dispatch | [ops-lead-guide.md](03-usage/ops-lead-guide.md) |
| **Sys Admin & CLI** | `checklist-admin` CLI commands (`config db/llm`, `sync-hems`, `import-template`, etc.) | [sysadmin-and-cli.md](03-usage/sysadmin-and-cli.md) |

### Pillar 4 — Deployments Across All Platforms (`04-deployments/`)
| Page | Summary | Link |
|---|---|---|
| **Linux Server (Mini PC)** | Fedora 45 `sincera-mini` (`192.168.2.20`), PG 18, `systemd`, `firewalld`, SELinux, Caddy TLS | [linux-server-mini-pc.md](04-deployments/linux-server-mini-pc.md) |
| **Web Deployment** | React 19.3 + Vite SPA build, Caddy static + SSE `flush_interval -1`, HTTP/2 & HTTP/3 | [web-deployment.md](04-deployments/web-deployment.md) |
| **Android Deployment** | Temurin JDK 21 + Android SDK, Expo CNG, `arm64-v8a` APK, USB/Wireless ADB, EAS `.aab` | [android-deployment.md](04-deployments/android-deployment.md) |
| **iOS Deployment** | Building iOS without a Mac via Expo EAS Build, Apple Developer setup, TestFlight & Store | [ios-deployment.md](04-deployments/ios-deployment.md) |

### Pillar 5 — Operations, Security & Localization (`05-operations/`)
| Page | Summary | Link |
|---|---|---|
| **Security & Privacy** | Fail-closed auth, `scrypt`, JWT/SSE tickets, BYOD 48h purge, HEMS PII exclusion, retention | [security-and-privacy.md](05-operations/security-and-privacy.md) |
| **Localization & LLM** | `en`/`sv`/`es` UI bundles, mixed-language items, PG hash cache, Qwen4 safeguards | [localization-and-llm.md](05-operations/localization-and-llm.md) |
| **Troubleshooting Runbook** | Real issues hit & exact fixes (Caddy, SELinux, Metro `node:crypto`, ADB, Gradle, tests) | [troubleshooting-runbook.md](05-operations/troubleshooting-runbook.md) |

### Pillar 6 — Reference (`06-reference/`)
| Page | Summary | Link |
|---|---|---|
| **Q&A and FAQ** | Direct answers covering product, Expo Go vs native apps, LLM, HEMS, security, hosting | [qa-and-faq.md](06-reference/qa-and-faq.md) |
| **Glossary** | Canonical definitions of domain, technical, and operational terms | [glossary.md](06-reference/glossary.md) |
