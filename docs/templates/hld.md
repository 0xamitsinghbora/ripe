# High-Level Design (HLD) — `<Feature Name>`

> **Status:** `Draft` | `In Review` | `Approved` | `Implemented` | `Superseded`
> **Requirements Spec:** [requirements.md](./requirements.md)
> **Issue(s):** `ISSUE-XXXX`
> **Owner:** `<name>` · **Created:** `YYYY-MM-DD` · **Last Updated:** `YYYY-MM-DD`

---

## 1. Context & Scope

- **Summary:** Concise overview of the architectural approach and which FR/NFR IDs it satisfies.
- **Non-goals:** Explicitly excluded architecture work.

---

## 2. System Architecture & Component Boundaries

Diagram the layers involved. Respect Ripe's strict import boundaries:
`shared/` (pure TS) → `server/` (Hono + Drizzle + Valkey + R2 + Gemini) and `lib/` (hooks, repos, MMKV) → `components/` + `app/` (thin UI).

```mermaid
flowchart LR
    App["Mobile App (app/ + components/)"] --> Lib["Client Logic (lib/ + MMKV)"]
    Lib --> API["API Server (server/src/routes/)"]
    API --> Domain["Services / Engines (server/src/ + shared/)"]
    Domain --> DB[("PostgreSQL (Drizzle)")]
    Domain --> Cache[("Valkey (Cache / Quotas / Limits)")]
    Domain --> R2[("Cloudflare R2 / RustFS")]
    Domain -.->|"Only if deterministic path insufficient"| AI["Gemini API"]
```

| Component / Folder | Responsibility | Allowed Dependencies | Forbidden Dependencies |
| --- | --- | --- | --- |
| `shared/<domain>/` | Pure types, math, deterministic rules | None (pure TS) | React, RN, Expo, Node built-ins |
| `server/src/<domain>/` | HTTP routes, persistence, external APIs | `shared/`, server deps | `app/`, `components/`, `lib/` |
| `lib/<feature>/` | Client logic, hooks, repositories | `shared/`, `lib/api/client.ts`, `lib/db/repositories/` | JSX, `server/`, raw `fetch` to API |
| `app/` & `components/<feature>/` | Presentation & navigation | `lib/`, `components/ui/`, `lib/ui/` tokens | Business logic, direct MMKV, raw API calls |

---

## 3. Data Flow

Describe both **online** and **offline/fallback** flows:
1. User action in `app/` / `components/`
2. Local state / MMKV repository update (`lib/db/repositories/`)
3. API call via `lib/api/client.ts` (auth header, attestation if enabled, client cache/coalescing)
4. Server validation (`requestSchemas.ts`), auth/entitlement check, deterministic-first execution, optional Gemini call
5. Persistence (Postgres / Valkey / R2) and response back to client (`shared/api.ts`)

---

## 4. Scalability & Bottlenecks (Target: 100k MAU)

- **Expected traffic & burst profile:** Peak meal-time RPS (breakfast/lunch/dinner), payload sizes.
- **Database load:** Hot queries, required indexes, connection pool sizing (`DATABASE_POOL_MAX`, PgBouncer `DATABASE_PREPARE=false` considerations).
- **Caching & deduplication:** Client response cache (`lib/api/responseCache.ts`), Valkey/Postgres `lookup_cache`, single-flight coalescing, content/perceptual hash dedupe.
- **AI cost & latency:** Can deterministic rules or prebuilt libraries run first? Model choice (`DEFAULT_MODEL` vs. `DEFAULT_PHOTO_MODEL`), `thinking` level, `mediaResolution`, prefix caching, global daily circuit breaker (`AI_DAILY_GLOBAL_LIMIT`).
- **Storage & bandwidth:** Photo compression, presigned R2 uploads, lifecycle expiry (`7d`).
- **Known bottlenecks & mitigations:** List the top 1–3 failure modes under load and how each degrades gracefully.

---

## 5. Dev vs. Prod Pipeline & Rollout Plan

- **Dev environment:** Local Docker (`postgres`, `valkey`, `s3`/RustFS), `EVERYONE_PRO=true`, `AUTH_REQUIRED=false` (optional), scripted E2E server (`npm run e2e:server`) for Maestro.
- **Prod environment:** Coolify on Hetzner VPS + managed/containerized Postgres + Valkey + Cloudflare R2 + `AUTH_REQUIRED=true` + `EVERYONE_PRO=false` + production-only OTA update channel (note: evaluate self-hosted OTA update replacement as tracked in `docs/context/infra.md`).
- **Feature flag / migration strategy:** Backwards compatibility with older mobile binaries (`MIN_APP_VERSION`, OTA fingerprint runtime version).
- **Rollback plan:** How to revert safely if error rate, latency, or Gemini spend spikes.

---

## 6. Trade-Offs Considered

| Option | Pros | Cons | Decision |
| --- | --- | --- | --- |
| Option A | | | Chosen / Rejected |
| Option B | | | Chosen / Rejected |

---

## 7. Architecture Decision Records (ADRs)

### ADR-001: `<Short Decision Title>`
- **Context:** What forced this decision?
- **Decision:** What did we choose?
- **Consequences:** Positive and negative impacts, follow-up debt.

---

## 8. Security & Verification Strategy

- **Threat model notes:** Auth bypass, IDOR, quota abuse, webhook forgery, SSRF, prompt injection, secret leakage.
- **Verification plan:** Which unit, integration, golden, Maestro E2E, and live Gemini `evals/` checks prove this HLD works.

---

## 9. Human Review Sign-Off

- **Reviewer:** `<name>` · **Date:** `YYYY-MM-DD` · **Decision:** `[ ] Approved` · `[ ] Revise`
