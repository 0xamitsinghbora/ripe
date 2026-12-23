# High-Level Design (HLD) — Self-Hosted `expo-updates` Server

> **Status:** `Draft`
> **Requirements Spec:** [requirements.md](./requirements.md)
> **Issue(s):** Follow-up from `docs/context/infra.md`
> **Owner:** Engineering · **Created:** `2026-12-23` · **Last Updated:** `2026-12-23`

---

## 1. Context & Scope

- **Summary:** Embed an isolated, **Expo Updates Protocol v1**-compliant OTA update module inside Ripe's existing Dockerized `server/` (Hono 4 + Drizzle/PostgreSQL 16 + Valkey 8 + S3/RustFS/Cloudflare R2 + Node 22 `node:crypto`). Enforces **RSA-SHA256 code signing from day one**, isolates updates by `(channel, platform, runtimeVersion)`, deduplicates assets by SHA-256, and includes a CLI publish script wrapping `npx expo export`. Satisfies FR-1 through FR-9 with **zero new containers and zero new npm dependencies**.
- **Non-goals:** Separate microservice deployment today (kept cleanly extractable if load warrants it), web admin dashboard, rollback directives, staged rollouts, or replacing EAS Build/Submit.

---

## 2. System Architecture & Component Boundaries

```mermaid
flowchart LR
    Dev["Developer / CI"] -->|"1. npm run ota:publish"| CLI["Publish CLI (scripts/ota/)"]
    CLI -->|"2. npx expo export"| Dist["dist/ (metadata.json, hbc, assets)"]
    CLI -->|"3. Bearer OTA_PUBLISH_TOKEN"| Admin["/updates/admin/*"]
    Mobile["Mobile App (expo-updates)"] -->|"GET /updates/manifest (expo-* headers)"| Manifest["/updates/manifest"]
    Mobile -->|"GET /updates/assets/:platform/:hash (local) or R2 CDN (prod)"| Assets["Asset Store (RustFS / R2 / Disk)"]
    Manifest --> Mod["server/src/updates/"]
    Admin --> Mod
    Mod --> Valkey[("Valkey (Cached Signed Multipart)")]
    Mod --> DB[("PostgreSQL (ota_updates, ota_assets)")]
    Mod --> Assets
    Mod --> Signer["RSA-SHA256 Signer (node:crypto)"]
```

| Component / Folder | Responsibility | Allowed Dependencies | Forbidden Dependencies |
| --- | --- | --- | --- |
| `shared/ota.ts` | Pure TS types & constants (channels, platforms, header names, API payloads, SHA-256/semver/channel helpers) | None (pure TS) | React, RN, Expo, Node built-ins |
| `server/src/updates/` | Protocol v1 manifest builder, multipart serializer, RFC 8941 `expo-signature` RSA-SHA256 signer, S3/disk asset store, DB service | `shared/ota.ts`, Node 22 `node:crypto`, Drizzle, `@aws-sdk/client-s3`, Valkey | `app/`, `components/`, `lib/`, Better Auth, Gemini |
| `server/src/routes/updatesRoutes.ts` | Hono routes mounted at `/updates/*` (public protocol routes + token-gated `/updates/admin/*`) | `server/src/updates/`, `shared/ota.ts`, `zod`, `hono` | `/v1/*` attestation/user-auth middleware |
| `scripts/ota/keygen.ts` | Generates local RSA-2048 private key + self-signed X.509 cert (`certs/ota-*.pem`) | Node 22 `node:crypto` (or `openssl` check) | Secrets committed to git |
| `scripts/ota/publish.ts` | Runs `npx expo export --dump-assetmap`, parses `metadata.json`, computes hashes, uploads missing assets, registers & activates update | `shared/ota.ts`, Node 22 built-ins | App runtime imports |
| `app.config.ts` | Env-gated `updates.url`, `requestHeaders["expo-channel-name"]`, `codeSigningCertificate`, `codeSigningMetadata` | `expo/config` | Hardcoded private keys |

---

## 3. Data Flow

### Publish Flow (Developer / CI → Local Server)
1. Developer runs `npm run ota:publish -- --channel preview --platform android --message "..."`.
2. Script validates env (`OTA_SERVER_URL`, `OTA_PUBLISH_TOKEN`, channel), resolves `runtimeVersion` (using `@expo/fingerprint` / `npx expo-updates` or `expo config`), and runs `npx expo export --platform <...> --dump-assetmap --output-dir .ota-export`.
3. Script parses `.ota-export/metadata.json` and hashes every JS bundle (`.hbc`) and static asset (SHA-256 hex for storage key + base64url for manifest `hash`).
4. Script calls `POST /updates/admin/assets/check` with the list of SHA-256 hex digests; server returns which hashes are missing from `ota_assets`.
5. Script uploads only missing assets via `PUT /updates/admin/assets/:platform/:sha256` (server streams/writes to dedicated `S3_OTA_BUCKET` or `DATA_DIR/ota`, verifies SHA-256 digest of received bytes, inserts `ota_assets` row). Note: uploads go server-side through `@aws-sdk/client-s3` `PutObjectCommand` — **avoiding `ISSUE-0115`** (S3 presigned PUT `BadDigest`).
6. Script calls `POST /updates/admin/updates` with the metadata + ordered asset references; server verifies all referenced assets exist, generates a UUID `updateId`, builds and signs the canonical manifest JSON for `(channel, platform, runtimeVersion)`, writes `ota_updates` (`is_active = false`), then atomically flips `is_active = true` inside a DB transaction (deactivating prior active row for the same tuple) and invalidates the Valkey cache key.

### Client Check & Download Flow (Mobile App → Local Server / Prod R2)
1. `expo-updates` native module checks `GET /updates/manifest` on cold start (and `lib/updates/updates.ts` checks on foreground resume, throttled to 30 min).
2. Request sends `expo-protocol-version: 1`, `expo-platform`, `expo-runtime-version`, `expo-channel-name`, `expo-current-update-id`, `expo-embedded-update-id`, and `expo-expect-signature: sig, keyid="main", alg="rsa-v1_5-sha256"`.
3. Route validates headers (outside `/v1/*` attestation & auth), checks Valkey cache for active signed manifest bytes keyed by `ota:active:<channel>:<platform>:<runtimeVersion>`.
4. On cache miss, queries Postgres `ota_updates` (`is_active = true`), constructs the manifest JSON (asset URLs use `OTA_ASSET_PUBLIC_URL` in prod or `<origin>/updates/assets/:platform/:sha256` locally), computes `expo-signature` over the **exact UTF-8 bytes** with the RSA private key, and caches the result briefly (e.g., 60 s or invalidated on publish).
5. If no matching row exists OR `expo-current-update-id === active.id`, returns `multipart/mixed` with a signed `noUpdateAvailable` directive (or `204 No Content` when no directive is expected).
6. Otherwise returns `200 OK` with `Content-Type: multipart/mixed; boundary=...`, `expo-protocol-version: 1`, `expo-sfv-version: 0`, `cache-control: private, max-age=0`, containing the `manifest` part with `expo-signature: sig="...", keyid="main", alg="rsa-v1_5-sha256"` (and note: exact SFV byte-sequence vs quoted string verified against SDK 54 `expo-updates` client before shipping — see LLD §6).
7. Native `expo-updates` verifies the RSA signature against the embedded `certs/ota-certificate.pem`, downloads any missing assets from the manifest URLs, verifies each asset's `hash`, saves them locally, and applies the update on the next cold start.

### Offline / Failure Fallback
- If the server is unreachable, returns `5xx`, or returns an invalid signature, `expo-updates` rejects/ignores the check and keeps running the cached or embedded bundle with `fallbackToCacheTimeout: 0`.

---

## 4. Scalability & Bottlenecks (Target: 100k MAU)

- **Expected traffic & burst profile:** Immediately after publishing to `production`, clients check on next cold start/foreground (~500–2,000 req/min burst). Manifest responses are small (~2–10 KB); JS bundles (Hermes bytecode) are ~2–6 MB uncompressed (~600 KB–1.5 MB gzip/brotli).
- **Database load:** Single indexed lookup on `ota_updates (channel, platform, runtime_version, is_active)` where `is_active = true` — mitigated to near-zero by Valkey caching (key invalidated synchronously on activate + 60 s TTL safety net).
- **Caching & deduplication:**
  - Server Valkey caches the active update metadata + pre-signed manifest bytes (avoiding repeated RSA-SHA256 signing CPU work on bursts).
  - Assets are immutable (`Cache-Control: public, max-age=31536000, immutable`) and SHA-256 content-addressed so unchanged fonts/images are never re-downloaded or re-uploaded.
- **Storage & bandwidth:**
  - **Local dev:** Assets streamed from RustFS (`S3_OTA_BUCKET`) or disk via `/updates/assets/:platform/:sha256` so Android only needs `adb reverse tcp:8000 tcp:8000`.
  - **Production:** Set `OTA_ASSET_PUBLIC_URL=https://ota-cdn.<domain>` pointing directly to Cloudflare R2 (zero egress fee, edge-cached worldwide, zero Node RAM/CPU spent serving multi-MB bundles — avoids exacerbating `ISSUE-0113` high RSS and `ISSUE-0109` event-loop contention).
- **Known bottlenecks & mitigations:**
  1. **Co-location with synchronous meal-plan solver (`ISSUE-0109`):** Because `/updates/*` runs inside `server/`, heavy CPU work on `/v1/meal-plan` could stall manifest responses. Mitigation: `fallbackToCacheTimeout: 0` protects app launch; `ISSUE-0109` is already P0 to fix; module boundary allows splitting into a standalone container if needed.
  2. **Meal-photo 7-day S3 expiry wiping OTA bundles:** Mitigation: **Dedicated `S3_OTA_BUCKET`** (e.g., `ripe-ota`) with NO expiration rule, separate from `ripe-photos`.
  3. **In-memory upload buffering during publish:** Mitigation: Stream or bound asset upload size to 50 MB max; publish happens infrequently by admins only.

---

## 5. Dev vs. Prod Pipeline & Rollout Plan

- **Dev environment (this spec's immediate target):**
  - Existing `docker-compose.yml` (`postgres`, `valkey`, `s3`/RustFS) + new `s3-init` step creating `ripe-ota` bucket **without** any lifecycle expiry rule.
  - Local dev RSA keypair generated via `npm run ota:keygen` (`certs/ota-certificate.pem` embedded in dev/preview builds; `certs/ota-private.pem` git-ignored).
  - Server runs locally on `:8000`; Android reaches it via `adb reverse tcp:8000 tcp:8000`.
  - Publish with `npm run ota:publish -- --channel preview --platform android`.
- **Prod environment (future cutover, out of scope for v1 coding):**
  - Coolify deploys existing `server/Dockerfile` image with `OTA_SIGNING_PRIVATE_KEY` (separate prod RSA-2048+ keypair in Coolify secrets), `OTA_PUBLISH_TOKEN` (`>=32` random bytes), `S3_OTA_BUCKET=ripe-ota` on Cloudflare R2, and `OTA_ASSET_PUBLIC_URL` pointing to Cloudflare R2 custom domain (HTTPS).
  - `app.config.ts` sets `usesCleartextTraffic: false` for release builds (already tracked in `PROJECT_STATE.md`).
- **Backwards compatibility:** Older binaries built with `https://u.expo.dev/<projectId>` continue receiving updates from EAS until they upgrade to a native build containing the self-hosted URL + `certs/ota-certificate.pem`. Native fingerprint `runtimeVersion` guarantees new self-hosted JS bundles never reach incompatible binaries.
- **Rollback plan:** Publish a prior good export to the same channel (or activate a previously stored `ota_updates` row via an admin endpoint in v2) and invalidate Valkey cache; if a server issue occurs, clients keep running their last verified cached bundle.

---

## 6. Trade-Offs Considered

| Option | Pros | Cons | Decision |
| --- | --- | --- | --- |
| **A. Module inside existing `server/` (Hono + Postgres + RustFS/R2)** | Zero extra Docker containers/Coolify services, reuses Postgres/Valkey/S3/Docker/CI, zero new npm deps, saves RAM & avoids duplicating 1.1 GB Docker image (`ISSUE-0124`). Cleanly extractable later. | Shares Node event loop with `/v1/*` (`ISSUE-0109`) until fixed or extracted; shares container blast radius. | **Chosen** |
| **B. Standalone microservice container (`updates-server/`)** | Complete process & event-loop isolation; separate scaling and smaller image. | Extra Dockerfile, Coolify service, RAM cost, DB/S3 config duplication, and CI maintenance before OTA traffic justifies it. | Rejected (future extraction path preserved) |
| **C. Adopt open-source `expo/custom-expo-updates-server` / `xavia-ota`** | Faster initial demo. | Extra runtime/stack to maintain, harder to integrate with Ripe's existing Postgres/R2/env validation/code-signing workflow, extra dependencies. | Rejected |

---

## 7. Architecture Decision Records (ADRs)

### ADR-001: Embed self-hosted `expo-updates` inside `server/` (isolated module)
- **Context:** Ripe already runs `server/` in Docker (Hono, Postgres 16, Valkey 8, S3/RustFS/R2). Adding a separate OTA container adds operational overhead, CI cost, and RAM usage before production OTA traffic warrants it.
- **Decision:** Implement Protocol v1 routes and storage under `server/src/updates/` and `server/src/routes/updatesRoutes.ts`, mounted at `/updates/*` outside `/v1/*` auth/attestation middleware. Keep all dependencies scoped so the module can be mounted in a separate entrypoint (`updatesIndex.ts`) later if traffic or isolation requires it.
- **Consequences:** Zero new containers and zero new npm dependencies; requires strict care to keep `/updates/manifest` fast/cached and to serve prod asset bytes directly from Cloudflare R2.

### ADR-002: Enforce RSA-SHA256 code signing from day one
- **Context:** Public `/updates/manifest` endpoints do not use Better Auth or `X-App-Attest`. Without cryptographic code signing, a misconfigured proxy, compromised CDN, or MITM on local HTTP could inject arbitrary JS into mobile builds.
- **Decision:** Require `rsa-v1_5-sha256` code signing (`keyid="main"`) in both dev and prod from day one. Provide `scripts/ota/keygen.ts` for generating local dev keypairs; keep private keys strictly outside git and separate dev vs. prod keys.
- **Consequences:** Slightly more initial local setup (one keygen step before native rebuild), but matches production security posture and verifies the exact signing/verification path locally before ever shipping to users.

### ADR-003: Dedicated `S3_OTA_BUCKET` with no expiry + direct R2 CDN URLs in prod
- **Context:** The existing `ripe-photos` bucket configures a 7-day lifecycle expiration rule (`docker-compose.yml` `s3-init` & prod R2). Serving multi-MB Hermes bundles through Node would pressure RSS (`ISSUE-0113`) and CPU.
- **Decision:** Store OTA assets in a separate `S3_OTA_BUCKET` (default `ripe-ota`, no expiration rule) under `assets/<platform>/<sha256>` (or `DATA_DIR/ota` disk fallback in minimal dev). Proxy through `/updates/assets/:platform/:sha256` locally; set `OTA_ASSET_PUBLIC_URL` in production to serve straight from Cloudflare R2 CDN.
- **Consequences:** Zero risk of live bundles expiring; minimal VPS bandwidth/CPU load in production; simple `adb reverse tcp:8000 tcp:8000` workflow locally.

---

## 8. Security & Verification Strategy

- **Threat model notes:** Forged manifest injection (mitigated by mandatory RSA-SHA256 signing + pinned public cert), unauthorized publish (mitigated by fail-closed timing-safe `OTA_PUBLISH_TOKEN` Bearer auth), path traversal / corrupted asset upload (mitigated by strict 64-char hex SHA-256 validation + server-side digest check), accidental photo-lifecycle deletion (mitigated by dedicated `S3_OTA_BUCKET`), manifest endpoint DoS (mitigated by Valkey caching + IP rate limit).
- **Verification plan:**
  - Unit tests (`shared/ota.test.ts`, `server/test/updatesSigning.test.ts`): SFV formatting, RSA-SHA256 sign/verify round-trip, tampered byte rejection, channel/platform/runtimeVersion matching, hash validation.
  - Integration tests (`server/test/updatesRoutes.test.ts`): Full publish → check → upload → activate → manifest multipart parsing → `noUpdateAvailable` when current → unauthorized admin rejection → fail-closed when `OTA_PUBLISH_TOKEN` or signing key unset.
  - Live local Android verification (ADB): Local signed build pointing at `http://localhost:8000/updates/manifest`, publish a visible JS change via `npm run ota:publish`, confirm fetch + signature acceptance + cold-start application with screenshot inspection.

---

## 9. Human Review Sign-Off

- **Reviewer:** User (chat approval) · **Date:** `2026-12-23` · **Decision:** `[x] Approved` · `[ ] Revise`
