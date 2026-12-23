# Requirements Spec — Self-Hosted `expo-updates` Server (Local-First)

> **Status:** `Draft`
> **Issue(s):** Follow-up tracked in `docs/context/infra.md` & `docs/context/PROJECT_STATE.md` (no `ISSUE-XXXX` yet; assign when approved)
> **Owner:** Engineering · **Created:** `2026-12-23` · **Last Updated:** `2026-12-23`
> **Related Docs:** [HLD](./hld.md) · [LLD](./lld.md)

---

## 1. Problem & Goal

- **Problem statement:** Ripe currently points `updates.url` in `app.config.ts` to EAS Update (`https://u.expo.dev/<projectId>`). Paid EAS Update usage scales with monthly active updaters and bandwidth, creating recurring SaaS cost for releases that could be served from infrastructure Ripe already runs (local Docker stack for development/testing; Coolify + Hetzner VPS + Cloudflare R2 in production).
- **Target user / segment:** Ripe engineering (publishing and verifying OTA updates locally on Android/iOS builds) and all end users on release builds (`development`, `preview`, `production` channels) receiving signed JS/asset updates.
- **Proposed outcome:** A self-hosted, **Expo Updates Protocol v1**-compliant OTA server running locally inside the existing `server/` Docker stack (Postgres + RustFS/S3 + Node 22 Hono), enforcing **RSA-SHA256 code signing from day one**, supporting `development` / `preview` / `production` channels with fingerprint `runtimeVersion` matching, and paired with a CLI publish script wrapping `npx expo export`. Production deployment will use the same code with Cloudflare R2 and HTTPS behind Cloudflare.
- **Out of scope (v1):**
  - Rollback directives (`rollBackToEmbedded`) and staged percentage rollouts (follow-up v2).
  - Web admin dashboard UI for managing updates (CLI-only in v1).
  - Replacing EAS Build or EAS Submit (only EAS Update is replaced).
  - Production Coolify cutover or disabling EAS Update in live store binaries (requires separate rollout approval).
  - Adding third-party OTA SaaS or external npm packages.

---

## 2. Functional Requirements

| ID | Priority | Requirement | Affected Layer |
| --- | --- | --- | --- |
| FR-1 | Must | **Protocol v1 manifest endpoint** (`GET /updates/manifest`): Accept `expo-protocol-version: 1`, `expo-platform` (`ios` \| `android`), `expo-runtime-version`, `expo-channel-name`, `expo-current-update-id`, `expo-embedded-update-id`, and `expo-expect-signature`. Return `multipart/mixed` containing the `manifest` JSON part (with `expo-signature` header) when a newer update matches `(channel, platform, runtimeVersion)`, or a `noUpdateAvailable` directive (multipart) / `204 No Content` when up to date or no matching update exists. | `server` |
| FR-2 | Must | **Enforced RSA-SHA256 code signing**: Every manifest served must be signed with the server's RSA private key (`alg="rsa-v1_5-sha256"`, `keyid` configurable, default `"main"`), formatted as an RFC 8941 SFV `expo-signature` header on the exact raw UTF-8 manifest bytes. Server must fail closed at startup or on manifest serve when code-signing mode is enabled and the key is missing/invalid. A local script generates a dev X.509 certificate + private keypair (`certs/ota-certificate.pem` committed; private key git-ignored). | `server`, `scripts`, `app.config.ts` |
| FR-3 | Must | **Channel & fingerprint `runtimeVersion` matching**: Isolate updates by channel (`development`, `preview`, `production`), platform (`ios`, `android`), and exact `runtimeVersion` (matching Expo's `{ policy: "fingerprint" }` string). Never serve an update built for a different native fingerprint, platform, or channel. | `shared`, `server` |
| FR-4 | Must | **Content-addressed asset storage & serving**: Store JS bundles and static assets keyed by SHA-256 hash under the `ota/` prefix in the existing storage backend (RustFS locally, Cloudflare R2 in production, or disk fallback). Serve bytes via `GET /updates/assets/:platform/:hash` locally (with immutable cache headers and `Content-Type` / `content-encoding` preservation), and allow direct public/CDN base URL override (`OTA_ASSET_PUBLIC_URL`) in production so Node does not proxy large bundles. | `server` |
| FR-5 | Must | **Authenticated publish API**: Provide `POST /updates/admin/updates` (metadata + asset manifest registration), `PUT /updates/admin/assets/:sha256` (content-addressed asset upload, idempotent/deduped), and `POST /updates/admin/updates/:id/activate` (atomic channel pointer flip), authenticated with `Authorization: Bearer <OTA_PUBLISH_TOKEN>` using constant-time comparison. Fail closed (`503` / `401`) if `OTA_PUBLISH_TOKEN` is unset. | `shared`, `server` |
| FR-6 | Must | **CLI publish script** (`npm run ota:publish`): Wrap `npx expo export --platform <ios|android|all> --dump-assetmap`, parse `metadata.json` + exported bundles/assets, compute SHA-256 hashes (base64url for Expo manifest `hash` + hex for storage dedupe), verify/read `runtimeVersion`, skip already-uploaded assets, upload missing assets, register the update, and activate it on the requested `--channel` (`development` \| `preview` \| `production`). | `scripts` |
| FR-7 | Must | **Safe `app.config.ts` configuration**: Wire `updates.url`, `updates.requestHeaders["expo-channel-name"]`, `updates.codeSigningCertificate`, and `updates.codeSigningMetadata` via environment variables (`EXPO_UPDATES_URL`, `EXPO_UPDATES_CHANNEL`, `EXPO_UPDATES_CERT_PATH`) so local builds target the self-hosted server with code signing enabled while preserving an explicit fallback path during migration. | `app.config.ts` |
| FR-8 | Should | **Update history & status CLI** (`npm run ota:list` or `GET /updates/admin/updates`): List published updates per channel/platform/runtimeVersion with active status, createdAt, git commit/message metadata, and asset count so operators can inspect what is live. | `server`, `scripts` |
| FR-9 | Should | **Graceful offline & error behavior on mobile**: Reuse existing `lib/updates/updates.ts` behavior (`checkAutomatically: "ON_LOAD"`, `fallbackToCacheTimeout: 0`, foreground check every 30 min, apply on next cold start). When the self-hosted server is down or returns an invalid signature, the app keeps running its current/embedded bundle without crashing or blocking startup. | `lib` (existing) |

### User Flows & Edge Cases
- **Happy path (publish & receive):**
  1. Developer generates local dev signing cert/key (`npm run ota:keygen`), starts local Docker stack (`npm run stack:up`), configures `server/.env` with `OTA_SIGNING_PRIVATE_KEY_PATH` (or base64 env) and `OTA_PUBLISH_TOKEN`.
  2. Developer builds local Android release/preview binary with `EXPO_UPDATES_URL=http://localhost:8000/updates/manifest`, `EXPO_UPDATES_CHANNEL=preview`, and embedded `certs/ota-certificate.pem`.
  3. Developer runs `adb reverse tcp:8000 tcp:8000` and launches the app (boots embedded bundle).
  4. Developer makes a JS-only change, runs `npm run ota:publish -- --channel preview --platform android --message "test"`.
  5. Next foreground/cold start checks `/updates/manifest`, verifies `expo-signature` against embedded cert, downloads the new Hermes bundle + changed assets, caches them, and applies on the next cold start.
- **No-op / already on latest:** `expo-current-update-id` equals active update ID → server returns signed `noUpdateAvailable` directive (or `204`).
- **Mismatched fingerprint / channel / platform:** No matching active row → server returns `noUpdateAvailable` (never serves an incompatible bundle).
- **Tampered manifest or wrong key:** Device rejects the signature and logs the error without applying the bundle.
- **Duplicate asset across releases:** Publish script checks existing SHA-256 hashes (or server returns already-present) and skips re-uploading unchanged images/fonts.
- **Offline / unreachable server:** Client keeps running cached/embedded bundle and retries on next foreground (30 min throttle).
- **Partial / failed publish:** Update row starts with `is_active = false` and only flips to `is_active = true` inside a DB transaction after all referenced assets are confirmed present in storage.
- **Entitlement & quota behavior:** OTA updates are platform infrastructure and never gated by Ripe Pro or AI quotas.

---

## 3. Non-Functional Requirements (NFRs)

Reference baseline targets in [`docs/architecture/HLD.md`](../architecture/HLD.md) (100k MAU).

| Category | Target / Constraint | Notes |
| --- | --- | --- |
| **Scale** | Up to 100k MAU; cold-start bursts after a release (e.g., 500–2,000 manifest req/min) | Manifest response is small (~2–10 KB) and cacheable per `(channel, platform, runtimeVersion)` in Valkey + Cloudflare CDN; production assets served straight from R2 public/CDN URLs. |
| **Latency** | `GET /updates/manifest` p95 `< 50 ms` (Valkey hit) / `< 150 ms` (DB hit) | Do not block on synchronous AI or meal-plan workloads; note `ISSUE-0109` risk when co-located in `server/`. |
| **Availability** | Best-effort non-blocking on mobile; 99.9% target for prod manifest endpoint | Mobile `fallbackToCacheTimeout: 0` ensures OTA outages never block app launch. |
| **AI Cost Budget** | `$0` (zero LLM calls) | Entirely deterministic. |
| **Storage & Bandwidth** | Content-addressed dedupe under `ota/assets/<platform>/<sha256>` | Unchanged assets stored once across updates; explicit retention/GC policy documented as v2 follow-up (never attach the 7-day meal-photo lifecycle rule to the OTA prefix/bucket!). |
| **Performance (Mobile)** | Zero added splash-screen wait; signature check runs natively in `expo-updates` | Applies on next cold start per `lib/updates/updates.ts`. |
| **Observability** | Reuse existing `ota_update_fetched` PostHog event (consent-gated) + Sentry server tags on `/updates/*` errors | Avoid logging signing keys or `OTA_PUBLISH_TOKEN`; avoid noisy per-asset stdout logging (`ISSUE-0117`). |

---

## 4. Business Constraints

- **Monetization / cost:** Eliminates paid EAS Update MAU/bandwidth fees using existing Hetzner VPS + Coolify + Cloudflare R2 infrastructure.
- **Regional / cultural rules:** Not applicable directly; ensures low-latency updates for India & global users via Cloudflare R2 CDN in production.
- **Platform parity:** Must support both Android (`android`) and iOS (`ios`) manifests and Hermes bundles (`hbc`). Local verification follows repo rule: **local Android emulator/device over ADB only** (no Expo cloud builds/emulators).
- **Dev vs. Prod separation:**
  - Local dev: `http://localhost:8000/updates/manifest` via `adb reverse`, RustFS bucket (separate prefix or bucket from 7-day `ripe-photos`!), dev signing keypair.
  - Production: HTTPS custom domain (e.g., `https://api.<domain>/updates/manifest` or `https://updates.<domain>/updates/manifest`), **separate production signing keypair** (stored only in Coolify/CI secrets, never reused from dev), Cloudflare R2 bucket with no auto-expiry rule, and `usesCleartextTraffic: false` for release builds.
- **Dependencies:** **Zero new npm dependencies** (use Node 22 built-in `node:crypto`, existing `hono`, `zod`, `drizzle-orm`, `@aws-sdk/client-s3`, `valkey`/`ioredis`, and existing `expo` CLI).

---

## 5. Security & Safety Requirements

- [x] Authentication & authorization defined: `/updates/manifest` and `/updates/assets/*` are intentionally public to native apps (outside `/v1/*` Better Auth & `X-App-Attest` middleware) because native `expo-updates` clients cannot attach user session tokens before boot and verify integrity via RSA-SHA256 code signing. All `/updates/admin/*` routes require `Authorization: Bearer <OTA_PUBLISH_TOKEN>` (timing-safe compare; fail closed when unset).
- [x] Rate limiting specified: Apply shared IP rate limit to `/updates/manifest` (generous enough for NAT/carrier-grade IPs in India, e.g., 120 req/min/IP) and strict rate limit to `/updates/admin/*` (e.g., 60 req/min/IP).
- [x] Input validation & size bounds defined: Zod validation on headers, query params, and publish metadata; strict allowlist on `channel`, `platform`, `sha256` hex regex, and `runtimeVersion`; `bodyLimit` on asset uploads (e.g., 50 MB max bundle size) and metadata JSON (1 MB max).
- [x] Path traversal / injection prevented: Asset keys are validated as lowercase 64-char hex SHA-256 digests and verified against uploaded bytes before storage (reject mismatched SHA-256). Never construct filesystem paths from raw user strings.
- [x] Secrets handling confirmed: Private signing key (`OTA_SIGNING_PRIVATE_KEY` PEM/base64 or `OTA_SIGNING_PRIVATE_KEY_PATH`) and `OTA_PUBLISH_TOKEN` never committed to git, never bundled into the app, and never logged. Only the public X.509 certificate (`certs/ota-certificate.pem`) is embedded in the app. All new env vars documented in `.env.example` and `server/.env.example`.
- [x] No untrusted external URL fetches (no SSRF surface) and no LLM calls.
- [x] App permissions unchanged.

---

## 6. Measurable Success Criteria

| Metric | Baseline | Target | Measurement Source |
| --- | --- | --- | --- |
| Local end-to-end signed OTA cycle (build → publish → fetch → verify → apply on cold start) | Uses EAS Update cloud | Passes on local Android device/emulator via ADB | Local ADB verification + screenshot |
| Signature verification enforcement | Unsigned or EAS-managed | 100% of served manifests carry valid `rsa-v1_5-sha256` signature; tampered manifest rejected | `server/test/updates.test.ts` + device test |
| Asset deduplication on repeat publish | Re-uploaded per EAS update | 0 re-uploads for unchanged assets | Publish CLI output + integration test |
| Protocol & unit test coverage | 0 tests | All FRs + security cases passing in `npm run verify` | `server/test/updates.test.ts`, `shared/*.test.ts` |
| Monthly EAS Update cost (after prod cutover) | EAS paid tier | `$0` | Billing dashboard |

---

## 7. Open Questions

- [ ] **Bucket isolation (local RustFS & prod R2):** Confirm whether to use a dedicated `S3_OTA_BUCKET` (recommended so the 7-day expiry rule on `ripe-photos` can **never** delete live OTA bundles) or a separate bucket lifecycle rule scoped strictly to `photos/`.
- [ ] **Dev signing key handling:** Confirm storing the **public** dev cert at `certs/ota-certificate.pem` (committed) and the **private** dev key at `certs/ota-private.pem` (git-ignored, generated per developer machine or shared via password manager).
- [ ] **Default `app.config.ts` URL during transition:** Confirm whether `updates.url` should stay on `u.expo.dev` unless `EXPO_UPDATES_URL` is explicitly set (safer during transition), or switch default immediately after local validation.

---

## 8. Human Validation (Mandatory Before HLD / Implementation)

> **Hard gate:** Do **not** begin implementation or modify `app.config.ts` / `server/` code until a human signs off below.

- **Reviewer:** User (chat approval)
- **Decision:** `[x] Approved` · `[ ] Approved with changes` · `[ ] Needs revision`
- **Date:** `2026-12-23`
- **Notes / Constraints Confirmed:** Approved via "yeah go ahead": embedded `server/` module, RSA-SHA256 code signing from day one, dedicated `S3_OTA_BUCKET` (`ripe-ota`), public cert committed at `certs/ota-certificate.pem` with private key git-ignored, `EXPO_UPDATES_URL` override keeping EAS fallback during transition.
