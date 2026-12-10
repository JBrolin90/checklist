# Reusable Project Planning & Architecture Templates

This folder contains generic, evolving templates designed to kickstart new software projects through an interactive, step-by-step Principal Software Architect discovery process—eliminating the need to start from scratch every time.

## Included Templates
- [PRD.template.md](PRD.template.md) — Product Requirements, User Roles, Workflows, State Machines, NFRs, and V1-vs-Future Scope Matrix.
- [ARCHITECTURE.template.md](ARCHITECTURE.template.md) — Principles, System Context, Monorepo/Module Boundaries, Ports & Adapters, Data Model, Security, UI Isolation, and Operations.
- [TASKS.template.md](TASKS.template.md) — AI Agent / Team Role Ownership, Quality Gates, Parallel Workstreams, Phased Delivery Plan, and Post-1.0 Backlog.

---

## Standard 6-Step Interactive Discovery Playbook

When kicking off a new project (with an AI Architect or human team), align step-by-step **before writing application code**:

1. **Domain, Roles & Core Workflows:** Clarify personas, tenancy model (single-tenant vs. multi-tenant-ready vs. SaaS), core entities, lifecycles, concurrency/collaboration, and admin boundaries.
2. **Dimensioning, Scale & Non-Functional Requirements:** Define V1 vs. 3-year user/data volume, retention & auto-inactivation policies, target hardware/hosting, latency/uptime expectations, security, BYOD/privacy, and onboarding/auth.
3. **Connectivity, Offline & Synchronization Strategy:** Decide online-only vs. offline-first, pre-fetching/caching, conflict resolution rules, media upload/purge policies, and real-time push vs. polling.
4. **Localization & Internationalization (i18n/l10n):** Separate static UI localization from dynamic user/content translation, define language tagging, LTR/RTL scope, caching, and graceful degradation.
5. **Technology Stack & Client Strategy:** Align on language(s), backend, database, mobile/web/CLI client approach, networking/TLS/ingress, and storage abstractions.
6. **Architecture Guidelines, Development Roles & Operations:** Lock modularity/extractability rules (DRY, SRP, Ports & Adapters), AI/human development roles (including UI Designer isolation), Git workflow, testing strategy, deployment packaging (`systemd`/containers), backups, and any legacy/previous-incarnation audits.

Only once all 6 steps are aligned, synthesize the decisions into `/docs/PRD.md`, `/docs/ARCHITECTURE.md`, and `/docs/TASKS.md`.

---

## How to Evolve These Templates Over Time
After each project reaches Milestone 1 / Release 1.0:
1. Review any requirements or architectural pitfalls discovered late in implementation.
2. Promote recurring safeguards (e.g., auth checks, test-schema isolation, backup runbooks, UI token boundaries) into these templates.
3. Increment the template version header and keep a short changelog entry below.

### Template Changelog
- **v1.0 (2026-12-10):** Initial generic templates extracted from the Checklist Management System V2 architecture workshop.
