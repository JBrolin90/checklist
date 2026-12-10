# Software Architecture & Engineering Guidelines — <PROJECT_NAME>

> **Template Version:** 1.0  
> **Status:** Draft | Aligned | Approved  
> **Architecture Style:** <e.g., Modular Monolith with Extractable Packages (Hexagonal / Ports & Adapters)>  
> **Target Runtime:** <e.g., Native Linux `systemd` services | Docker Compose | Cloud>

---

## 1. Architectural Principles & Non-Negotiable Guardrails

1. **Modular Monolith & Extractable Libraries:** Each application and internal library lives in its own directory with its own manifest, build config, and unit tests. Zero circular dependencies.
2. **DRY, SRP & Small-File Discipline:** Single source of truth for schemas/contracts (`packages/shared`); strict separation between routing, business logic, persistence, and UI presentation. Keep every source code file within **~200 lines** and **strictly under 300 lines** (enforced via linter `max-lines` and review).
3. **Hexagonal Architecture (Ports & Adapters):** Domain services depend strictly on interfaces (`StorageProvider`, `LlmProvider`, `SyncProvider`, `Clock`, etc.), never concrete infrastructure SDKs.
4. **Fail-Closed Security by Default:** Every protected HTTP and streaming endpoint requires explicit authentication, role validation, tenant scoping, and resource ownership checks—never optional or fallback-driven.
5. **Future-Ready Bounded Contexts:** Separate **Core Master Data** from **Application-Specific Domain Tables**, and scope tenant-owned records with `tenant_id` from day one.
6. **Isolated UI Design System:** Keep visual tokens, typography, spacing, and reusable primitives in a standalone `packages/ui-design` package so UI design can evolve independently of business logic.

---

## 2. System Context & Deployment Topology

```mermaid
flowchart TB
    subgraph Clients["Client Applications"]
        Web["Web Client"]
        Mob["Mobile Client (iOS & Android)"]
        CLI["Admin CLI"]
    end

    subgraph Ingress["Ingress & TLS"]
        Proxy["Reverse Proxy (e.g., Caddy Auto-TLS)"]
    end

    subgraph Server["Application Host"]
        API["Backend Server (Modular Monolith)"]
        Store["Local / Object Storage"]
    end

    subgraph External["Databases & Services"]
        DB[("Primary Database (e.g., PostgreSQL)")]
        Ext1["External AI / API Service"]
        Ext2[("Legacy / External Sync Source")]
    end

    Web --> Proxy
    Mob --> Proxy
    CLI --> Proxy
    Proxy --> API
    API --> DB
    API --> Store
    API --> Ext1
    API --> Ext2
```

### Runtime & Hosting Notes
- **Development Environment:** <Local workstation setup, dev DB, isolated test schema.>
- **Production Packaging:** <Native `systemd` units vs. containers, reverse proxy, DDNS/DNS.>
- **Backup Strategy:** <Automated backup tool, encryption, maintenance window, restore tests.>

---

## 3. Repository & Extractable Package Architecture

```text
<project-root>/
├── apps/
│   ├── api/                 # Backend server (composition root + domain route modules)
│   ├── web/                 # Web application
│   ├── mobile/              # Mobile application (if applicable)
│   └── cli/                 # Operations / Admin CLI
├── packages/
│   ├── shared/              # Domain types, validation schemas, OpenAPI DTOs, i18n, pure logic
│   ├── db/                  # Extractable DB client, ORM schema, migrations, repositories
│   ├── ui-design/           # Isolated design tokens, themes, and layout specifications
│   └── <adapter-pkg>/       # Self-contained extractable adapters (llm, storage, sync, etc.)
├── docs/
│   ├── PRD.md
│   ├── ARCHITECTURE.md
│   └── TASKS.md
└── deploy/
    └── <systemd|docker>/    # Deployment unit templates & proxy configs
```

### Strict Dependency Graph (Acyclic)

```mermaid
flowchart LR
    Shared["packages/shared"]
    UIDesign["packages/ui-design"]
    DB["packages/db"]
    Adapter["packages/<adapter>"]

    API["apps/api"]
    Web["apps/web"]
    Mobile["apps/mobile"]
    CLI["apps/cli"]

    DB --> Shared
    Adapter --> Shared
    UIDesign --> Shared

    API --> Shared
    API --> DB
    API --> Adapter

    Web --> Shared
    Web --> UIDesign
    Mobile --> Shared
    Mobile --> UIDesign
    CLI --> Shared
```

**Enforcement Rule:** Packages in `packages/*` MUST NEVER import from `apps/*`.

---

## 4. Core Extractable Module Interfaces (Ports & Adapters)

> *Define the core TypeScript (or target language) interfaces that isolate external systems and future capabilities.*

```ts
// Example Port
export interface StorageProvider {
  put(tenantId: string, pathHint: string, data: Buffer, mimeType: string): Promise<StoredBlob>;
  getStream(storageKey: string): Promise<NodeJS.ReadableStream>;
  delete(storageKey: string): Promise<void>;
}
```

*(Add interfaces for LLM/AI, external sync, notifications, time/location tracking, realtime broker, and clock.)*

---

## 5. Data Architecture & Bounded Contexts

### 5.1 Entity-Relationship Diagram

```mermaid
erDiagram
    tenants ||--o{ users : contains
    tenants ||--o{ core_entities : owns
    core_entities ||--o{ domain_records : generates
    domain_records ||--o{ audit_events : audits
```

### 5.2 Core Master Data vs. Domain Tables
- **Core Master Data (Shared Foundation):** <List tables intended to outlive legacy systems and serve future modules.>
- **Application Domain Tables:** <List feature-specific tables, snapshot rules, and append-only audit tables.>
- **Migration & Test-Schema Policy:** <Versioned migrations; isolated test schema on dev DB.>

---

## 6. Key Runtime Sequences

### 6.1 Primary Request / Processing Flow

```mermaid
sequenceDiagram
    actor User as Client App
    participant API as Backend API
    participant DB as Database
    participant Ext as External Service

    User->>API: Request (Authenticated)
    API->>DB: Read / Check Cache
    alt Cache miss or external call needed
        API->>Ext: Call External Service
        alt Success
            Ext-->>API: Result
            API->>DB: Persist / Cache Result
        else Failure / Timeout
            Note over API: Graceful degradation policy
        end
    end
    API-->>User: Validated Response
```

---

## 7. Security, Auth & Client Architecture

- **Authentication Flow:** <Token types, TTLs, refresh rotation, password hashing, OTP/SSO rules.>
- **Authorization Model:** <Global `requireAuth`, role checks, tenant scoping, resource ownership checks.>
- **Client Architecture:** <Web SPA/SSR, Mobile native framework, secure credential storage, offline/media sandboxing.>
- **UI Design Isolation:** <How `packages/ui-design` decouples visual iteration from app logic.>

---

## 8. Lessons Harvested from Prior Projects / Incarnations *(Optional)*

| Area | Prior Finding | Decision for This Project (Keep / Upgrade / Discard) |
|---|---|---|
| <Area 1> | <What worked or failed previously> | <Concrete architectural rule> |

---

## 9. Testing, Observability & Operations

- **Unit Tests:** Mandatory per package and submodule (mocked ports, deterministic `Clock`).
- **Integration Tests:** Run against an isolated database test schema covering migrations, RBAC/fail-closed auth, tenant isolation, and critical transactions.
- **Contract Validation:** Schema validation (e.g., Zod) on all inputs + auto-generated OpenAPI documentation.
- **Observability:** Structured JSON logs (redacting secrets/tokens/PII), `/health` (liveness), `/ready` (dependency checks).
