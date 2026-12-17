# Production Architecture, Hosting & Scaling Plan (0 → 1 Billion Users)

This document is the end-to-end infrastructure, hosting, AI cost, and scaling blueprint for **Ripe**, aligned with the phased global rollout and unit-economics targets in [`docs/pricing/`](../pricing/01_global_rollout_master_plan.md).

---

## 1. Current Codebase Audit (What Is Solid vs. What Must Change)

### What is already production-grade
- **API Framework & ORM:** `Hono` + `Drizzle` (`server/src/app.ts`, `server/src/db/client.ts`) are fast, lightweight, and type-safe. There is zero reason to rewrite away from Hono before 1M+ users.
- **Database Engine:** PostgreSQL 16+ everywhere (`docker-compose.yml` locally via `postgres:16-alpine`; `server/src/env.ts` enforces `DATABASE_URL` in both development and production via `postgres-js`).
- **Edge Proxy Support:** `TRUSTED_PROXY=cloudflare` (`CF-Connecting-IP`) is already implemented in `server/src/env.ts` and `server/src/app.ts`.
- **90/10 Deterministic Core:** Meal/workout generators (`shared/planning/`), TDEE check-ins, and nutrient resolution (`server/src/services/foods.ts`) are deterministic—AI never invents macro numbers.
- **On-Device OCR Foundation:** `react-native-executorch` is already wired in `lib/ocr/initOcr.ts`.

### Prototype gaps that block a paid business launch
| Gap | Current State in Repo | Risk in Production |
| :--- | :--- | :--- |
| **Authentication** | Open endpoints (`server/src/app.ts`); no user accounts | Cannot identify users, sync data, or enforce lifetime free-scan limits. |
| **Entitlements & Quotas** | IP-only in-memory `Map` (`server/src/rateLimit.ts`); `allowModel: true` hardcoded | Attackers on rotating IPs can drain your Gemini bill; mobile CGNAT penalizes innocent users; restarts reset limits. |
| **Photo Storage** | Local disk or Postgres `photo_blobs` (`server/src/services/photos.ts`), up to 12 MB (`MAX_PHOTO_BYTES`); unauthenticated `GET /v1/photos/:id` | Bloats Postgres backups, breaks horizontal scaling on disk, and leaks private meal photos without auth. |
| **User Data Persistence** | Local MMKV only (`lib/db/repositories/`) | Paid users lose meal/workout history when reinstalling or switching phones. |
| **Container Startup** | `server/Dockerfile` runs `npx tsx src/index.ts`; `openDb()` runs `migrate()` on every boot | Higher cold-start/runtime overhead; concurrent container boots race on migrations. |
| **AI Route Ordering** | Constraint/voice/check-in routes in `server/src/app.ts` call Gemini *before* deterministic parsers | Wastes LLM tokens on inputs local rules can already parse cleanly. |
| **Observability** | Console logs only; no Sentry or PostHog | Blind to crashes, latency spikes, and onboarding/paywall funnel drop-offs. |
| **Platform Alignment** | `package.json` & `AGENTS.md` emphasize Android (`react-native-health-connect`), whereas Phase 1 (`01_global_rollout_master_plan.md`) specifies iOS-first (HealthKit + Apple Pay) | Ensure iOS build, HealthKit sync, and StoreKit/RevenueCat are verified prior to Phase 1 AU/CA/UK/SG ads. |

---

## 2. Stage 1 Architecture: 0 → 10,000 Users (Minimum-Cost Production)

Design goal: Keep fixed infrastructure between **\$0 (on credits) and ~\$20/month**, maintain full portability (zero cloud lock-in), and eliminate single-server data-loss risks.

```mermaid
flowchart LR
    App["Ripe Mobile App (iOS / Android)"] -->|"HTTPS + JWT"| CF["Cloudflare Free (DNS / TLS / WAF / DDoS)"]
    App -->|"Presigned PUT (Compressed <=200KB JPEG)"| R2["Cloudflare R2 (Photos + 7-30d Lifecycle Expiry)"]
    CF -->|"CF-Connecting-IP"| Traefik["Coolify / Traefik Proxy"]

    subgraph VPS["Single 8 GB NVMe VPS (Credit Host -> Hetzner CX33)"]
        Traefik --> API["Hono API (Compiled JS) + Better Auth"]
        API --> Valkey["Valkey / Redis (Tier Quotas + Hot Cache)"]
        API --> PG["PostgreSQL 16/17 (Users, Subs, Sync, Logs)"]
    end

    PG -.->|"Daily Encrypted pg_dump"| Backup["R2 Backup Bucket / Hetzner Storage Box"]
    API -->|"Vision / Coach / Recipes"| Gemini["Google Gemini API (Paid Billing)"]
    RC["RevenueCat / Stripe / Razorpay"] -->|"Signed Webhooks"| CF
```

### A. Hosting Strategy: Free Credits First → Hetzner Long-Term

Because the backend is a standard Dockerized Node service backed by Postgres and S3-compatible R2, **you can start on free cloud credits and migrate in ~15 minutes later**.

1. **While burning free promo/startup credits (Vultr, Linode/Akamai, DigitalOcean):**
   - **All three** offer data centers in all four Phase 1 launch markets: **Sydney, Singapore, London, and Toronto**.
   - Recommended spec: **8 GB RAM / 4 vCPU** if running **Coolify** (~600–800 MB RAM overhead for control plane + Traefik), or **4 GB RAM / 2 vCPU** if using **Kamal 2**.
   - *Bonus:* If eligible for **Google Cloud for Startups**, Google Cloud Run + Cloud SQL + Vertex AI credits also pay directly for **Gemini API tokens**, eliminating your largest cash burn.
   - *Avoid:* **Oracle Cloud Always Free** for primary production (halved to 2 OCPUs / 12 GB RAM, suffers `Out of host capacity` errors, 7-day idle reclamation, and sudden account bans) and **Contabo** (CPU steal / noisy neighbors hurt Postgres latency).

2. **When credits expire (or starting cash-only):**
   - **Primary choice:** **Hetzner Cloud `CX33`** (4 vCPU, 8 GB RAM, 80 GB NVMe, 20 TB EU traffic) at **~€8.49/mo** (+ ~€0.50/mo IPv4) in Germany/Finland, or US-East / Singapore at ~20–40% regional markup. Create and verify your Hetzner account early—automated KYC rejects VPN signups.
   - **Backup choice:** **Netcup `VPS 1000 G12.5`** (4 vCore, 8 GB RAM, 128 GB NVMe) at **~€12.18–€14.01/mo**.

3. **Zero-downtime 15-minute migration runbook (Credit VPS → Hetzner):**
   1. Keep photos and `pg_dump` backups on **Cloudflare R2** from Day 1 (never on the VPS host's object storage).
   2. Provision Hetzner VPS + install Coolify/Kamal.
   3. Put API in brief read-only/maintenance mode (or pause writes), push final `pg_dump`, restore on Hetzner Postgres.
   4. Flip the A/AAAA record in Cloudflare DNS (TTL 60s) to the Hetzner IP.

### B. Open-Source PaaS Choice

| Tool | Best For | RAM Overhead | Features |
| :--- | :--- | :--- | :--- |
| **Coolify** *(Recommended)* | Web UI, zero-ops feel (self-hosted Railway) | ~600–800 MB | Git auto-deploy, Traefik SSL, 1-click Postgres + Valkey, built-in scheduled S3 (`R2`) DB backups, multi-server scaling. |
| **Dokploy** | Lighter UI alternative to Coolify | ~350–500 MB | Docker/Traefik UI, templates, S3 backup scheduling. |
| **Kamal 2** | CLI-only, max RAM for app | ~0 MB control plane | Zero-downtime `kamal-proxy` deploys from GitHub Actions, Docker accessories for Postgres/Valkey. |

### C. Core Stack Components (0 → 10,000 Users)

1. **Compute (`server/Dockerfile`):**
   - Bundle TypeScript at Docker build time (`tsup` / `esbuild` → `node dist/index.js`) instead of running `npx tsx src/index.ts`.
   - Move Drizzle migrations (`drizzle-kit migrate`) into a pre-deploy CI/release command instead of running on container startup.
2. **Database (`PostgreSQL 16/17` on VPS):**
   - Add core business tables alongside existing tables (`lookup_cache`, `photos`, `meal_corrections`, `food_requests`, `food_reports`):
     - `users` (id, email, auth provider IDs, region, created_at)
     - `subscriptions` (user_id, source: `revenuecat|stripe|razorpay`, product_id, status, expires_at)
     - `user_sync_state` / normalized `meal_logs`, `workout_logs`, `bodyweight_logs`, `user_profiles` (cloud backup for MMKV)
     - `ai_usage_ledger` (user_id, endpoint, model, input_tokens, output_tokens, thinking_tokens, created_at)
   - Note: Keep `lookup_cache` hot keys in **Valkey** rather than hammering Postgres on every barcode/recipe read.
3. **Authentication (`Better Auth` inside Hono + Drizzle):**
   - Zero external auth SaaS fees; uses your existing Postgres and Hono router.
   - Support **Sign in with Apple** (mandatory for iOS apps with third-party login), **Google Sign-In**, and **Email OTP**, issuing short-lived JWTs + rotating refresh tokens.
4. **Billing & Entitlements (`02_global_pricing_matrix_sku_architecture.md`):**
   - **Mobile IAP:** **RevenueCat** (free up to \$2,500/mo Monthly Tracked Revenue, then 1%). Do not hand-roll App Store/Google Play receipt validation.
   - **Web-to-App (Phase 2+):** **Stripe** (Global + TrueMed/Flex HSA/FSA) and **Razorpay** (India UPI Prepaid).
   - **Enforcement:** RevenueCat/Stripe/Razorpay webhooks write subscription status into Postgres + invalidate the user's entitlement key in Valkey (`entitlement:{userId}`). Hono middleware reads entitlements in <1 ms.
5. **Photo Storage (`Cloudflare R2`):**
   - **Free tier:** 10 GB storage, 1M Class A ops, 10M Class B ops, **\$0 egress**.
   - **Implementation:** Compress meal photos on-device (max 1024px wide, JPEG ~150–250 KB) → app requests a short-lived presigned PUT URL from Hono → uploads directly to R2 → Hono passes image bytes/signed URL to Gemini.
   - **Cost guard:** Set an **R2 Lifecycle Rule** to auto-expire raw uploaded meal photos after **7–30 days** (keep permanent meal photos on-device in Expo FileSystem). At 200 KB/photo, 10 GB holds ~50,000 active server photos—keeping R2 at **\$0** well past 10K–50K users.
6. **Rate Limiting & Tier Quotas (`Valkey` / Redis):**
   - Replace in-memory IP buckets in `server/src/rateLimit.ts` with atomic Valkey `INCR` + `EXPIRE` keys scoped by `userId`:
     - **Tier-1 Free:** 3 lifetime AI scans (`quota:lifetime:{userId}` persisted in Postgres + cached in Valkey).
     - **India/Tier-3 Free:** 1 AI scan/day for Days 1–14 from `users.created_at`, then 0.
     - **Paid Subscriber:** 10 AI calls/day (soft-capped for abuse prevention) + IP fallback limit for unauthenticated routes (`/health`, webhooks).
7. **Transactional Email, Analytics & Monitoring:**
   - **Email:** **Resend** (3,000/mo free) or **Brevo** (300/day free) for OTPs, web receipts, Day-12 trial reminders, and dunning.
   - **Analytics & Errors:** **PostHog Cloud** (1M events/mo free) + **Sentry** (5K errors/mo free). **Do not** self-host PostHog or Sentry on an 8 GB VPS—their ClickHouse/Kafka stacks will OOM-kill Postgres.
   - **Server Metrics:** **Beszel** (~20 MB RAM) + **Dozzle** (Docker log viewer) + **Uptime Kuma** (or external ping on `/health`).

---

## 3. Security & Disaster Recovery Checklist (Self-Hosted VPS)

1. **Cloud Firewall (Outside the VM):**
   - Allow `80/tcp` and `443/tcp` **strictly from Cloudflare's published IPv4/IPv6 ranges**.
   - Allow `22/tcp` (SSH) **strictly from Tailscale (`tailscale0`) or your static IP**. Disable password SSH (`PasswordAuthentication no`).
   - Never expose PostgreSQL (`5432`) or Valkey (`6379`) to the public internet.
2. **Off-Site Encrypted Backups (Mandatory):**
   - Schedule automated daily `pg_dump` (or `wal-g` continuous archiving) encrypted and pushed to a separate **Cloudflare R2** bucket or **Hetzner Storage Box BX11** (€3.20/mo for 1 TB).
   - Enable **VPS Automated Snapshots** (~20% of VPS price, ~\$2/mo) for fast full-disk recovery.
   - **Run a restore drill** into a local Postgres container before turning on paid ads.
3. **OS Hygiene:**
   - Configure a **2–4 GB swap file** so traffic spikes never trigger Linux OOM-killer on Postgres.
   - Configure Docker daemon log rotation (`"max-size": "10m", "max-file": "3"`).
   - Enable `unattended-upgrades` for kernel/OS security patches.

---

## 4. End-to-End Cost Budget (0 → 50,000 Users)

Using Tier-1 unit economics from `04_unit_economics_90_day_launch_checklist.md` (~4% install-to-paid at ~\$100/yr blended):

| Line Item | **1,000 Users** (~40 Paid / ~\$330 MTR) | **10,000 Users** (~400 Paid / ~\$3,333 MTR) | **50,000 Users** (~2,000 Paid / ~\$16.6K MTR) |
| :--- | :--- | :--- | :--- |
| **VPS Compute + DB + Valkey + Auth** | **\$0** *(credits)* or **\$10–\$16** *(Hetzner)* | **\$0** *(credits)* or **\$10–\$16** *(Hetzner)* | **\$40–\$70** *(Split Hetzner DB + API boxes)* |
| **Cloudflare R2 (Photos, \$0 egress)** | **\$0** (Free 10 GB) | **\$0** (with 30-day lifecycle expiry) | **\$0–\$5** |
| **Off-Site Backups + Snapshots** | **\$0–\$4** | **\$0–\$4** | **\$5–\$12** |
| **Cloudflare DNS/WAF + Email + PostHog + Sentry** | **\$0** (Free tiers) | **\$0** (Free tiers) | **\$0–\$50** |
| **Gemini AI API (Paid Tier + Optimizations)** | **~\$3–\$10** | **~\$35–\$100** | **~\$180–\$500** |
| **RevenueCat** *(free <\$2.5K MTR, then 1%)* | **\$0** | **~\$33** | **~\$166** |
| **Total Monthly Cash Burn** | **~\$13 – \$30 / mo** | **~\$80 – \$155 / mo** | **~\$390 – \$800 / mo** |

- **Upfront / Annual Fixed Accounts:** Apple Developer (**\$99/yr**), Google Play (**\$25 one-time**), Domain (**~\$14/yr**).
- **Store Fees (Deducted from Revenue):** Apple/Google Small Business Program (**15%** on first \$1M/yr), Stripe (**~2.9% + \$0.30**).

---

## 5. AI Cost Engineering & Why Not to Self-Host LLMs Yet

### Why Gemini API beats self-hosted GPUs below 100K–300K MAU
- **Gemini Flash-Lite** (`gemini-3.5-flash-lite` default in `server/src/ai/model.ts`, ~\$0.10/1M input, ~\$0.40/1M output) costs **~\$0.0004 per photo** (~2,500 photos per \$1). Even stepping up to **Gemini Flash** (~\$0.30/1M in, ~\$2.50/1M out) for photos is **~\$0.0018 per photo**.
- **Cheapest 24/7 GPU servers:** Hetzner `GEX44` (20 GB VRAM RTX 4000 Ada) is **€184/mo (~\$200/mo)** + setup fee; RunPod `L40S`/`A40` (48 GB VRAM) is **\$0.59–\$1.09/hr (~\$430–\$795/mo)**. Serverless GPUs suffer 15–60s cold starts, breaking the 3-second logging UX.
- **Break-even:** \$200/mo buys **100,000–500,000 Gemini API calls/month**. Do not self-host models until AI spend exceeds **~\$1,000–\$2,000/month** and you have enough `meal_corrections` data to fine-tune an open-weight VLM (e.g., Qwen-VL / Gemma).
- **Important:** Enable paid billing on `GEMINI_API_KEY` (or move to Vertex AI) before launch so Google does not train on user meal photos and you avoid free-tier RPM/RPD throttling (`server/README.md`).

### Seven Immediate AI Optimizations in Ripe
1. **Flip Deterministic-First Order in `server/src/app.ts`:** `/v1/plans/constraints/parse`, `/v1/plans/workout/constraints/parse`, `/v1/workout/voice/parse`, and `/v1/nutrition/checkin/narrate` currently call Gemini *first* and fall back to deterministic parsers on failure. Reverse this: run local parsers first, and invoke Gemini only on low-confidence/ambiguous inputs (or for paid tiers only).
2. **Enforce Valkey Tier Quotas:** Lock `/v1/analyze/photo`, `/v1/coach/ask`, `/v1/recipes/*`, and `/v1/products/swaps` to exact `03_paywall_retention_ai_cost_engineering.md` limits per `userId`.
3. **Tune Thinking & Media Resolution:** Thinking tokens are billed as output tokens (`server/src/ai/gemini.ts`). Run `npm run eval:photos` (`server/scripts/eval-photos/run.ts`) to select the lowest `AI_PHOTO_THINKING` (`minimal`/`low`) and `AI_PHOTO_MEDIA_RESOLUTION` (`medium`/`low`) that preserves gram accuracy.
4. **1-Tap Repeat Meals ("Usual Breakfast"):** Surface recent/saved meals at the top of the logger on-device so repeat meals bypass the API completely (**\$0**).
5. **Expand On-Device ExecuTorch (`react-native-executorch`):** Keep nutrition label OCR (`lib/ocr/initOcr.ts`), barcode fallbacks, and simple text classification running locally on the device.
6. **Prebuild Recipes + Valkey Lookup Cache:** Keep running `npm run recipes:prebuild` and serve shared recipe/barcode lookups from Valkey before hitting Postgres or Gemini.
7. **Gemini Context Caching:** Cache long static prompt prefixes (such as `EXERCISE_LIBRARY` lists in voice workout parsing) once call volume scales.

---

## 6. Scaling Roadmap: 10,000 → 1,000,000,000 Users

| Stage | User Scale & Rollout Phase | Primary Bottleneck | Hosting & Compute | Database & Storage | AI & Search Architecture | Est. Monthly Infra (excl. AI) |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **1** | **0 → 10K** *(Phase 1: AU, CA, UK, SG)* | Fixed cash burn; missing auth/quotas | 1× 8 GB VPS (Credits or Hetzner `CX33`) + Coolify + Cloudflare Free | Postgres 16 + Valkey on same box; R2 (30d photo expiry) + daily R2 `pg_dump` | Gemini Flash-Lite/Flash + Valkey tier caps + deterministic-first routes | **\$10 – \$20** |
| **2** | **10K → 100K** *(Phase 2: US, UAE, Nordics + Web-to-App)* | Single-node SPOF; long-lived AI HTTP sockets; global RTT | Split into 2–4 Hetzner/Cloud nodes: dedicated API nodes (`ash`, `sin`, `fsn1`) behind Cloudflare Load Balancing | Dedicated 16–32 GB NVMe Postgres box + PgBouncer + WAL-G PITR backups; direct-to-R2 presigned uploads | Gemini Context Caching; Web-to-App Stripe/HSA webhook workers | **\$60 – \$200** |
| **3** | **100K → 1M** *(Phase 3: DACH/FR/JP/KR + Phase 4 India)* | AI COGS; live Open Food Facts rate limits; Postgres bloat | Hetzner cluster or AWS ECS / GCP Cloud Run (multi-region stateless APIs) + BullMQ/SQS async queues | Primary + Read-Replica Postgres; `lookup_cache` fully in Redis/Valkey; R2 cold lifecycle | Self-hosted **Typesense/Meilisearch** for FDC + OFF + regional barcodes; multi-provider AI fallback router | **\$250 – \$800** |
| **4** | **1M → 10M** *(Global Scale)* | Single Postgres writer WAL saturation; EU GDPR residency | Regional isolated stacks (`eu-central`, `us-east`, `ap-southeast`) routed via Edge Workers/GeoDNS | Partitioned Postgres (`meal_logs`, `workout_logs`) + **ClickHouse/BigQuery** for analytics/telemetry | On-device `ExecuTorch` / CoreML / LiteRT handles voice/text/food pre-classification (50–80% cloud cut) | **\$2K – \$8K** |
| **5** | **10M → 100M** *(Top-10 Consumer App)* | Monolithic DB ceiling; 3rd-party SaaS taxes (RevenueCat 1%, PostHog, Auth) | Dedicated microservices (Auth/Billing, Sync, Food Catalog, AI Pipeline) on EKS/GKE or bare-metal clusters | **Sharded Postgres (Citus)** / Vitess / Spanner keyed by `user_id`; internal receipt & analytics lakehouse | Fine-tuned distilled VLMs (trained on `meal_corrections`) served via **vLLM/Triton** on reserved GPUs + Gemini fallback | **\$20K – \$80K** |
| **6** | **100M → 1B** *(Hyperscale)* | Cross-region blast radius; compute fleet efficiency | **Cellular architecture** (5–10M user cells) behind global Anycast; critical sync/ingestion rewritten in **Go/Rust** | Global distributed metadata (Spanner/CockroachDB) + regional encrypted blob/lakehouse cells | Offline-first on-device AI & local SQLite/MMKV sync; cloud handles async reconciliation & rare long-tail queries | **\$250K+** *(multi-cloud / colocation)* |

---

## 7. Pre-Launch Engineering Checklist (Next Commits)

Following `docs/WORKFLOW.md` (`shared/` → `server/` → `lib/` → `app/`):

1. **`feat(server): compile production build & split CI migrations`** — Update `server/Dockerfile` to build JS (`tsup`) and remove boot-time `migrate()` race risk for multi-instance deploys.
2. **`feat(server): add Better Auth + Postgres user & entitlement schema`** — Add `users`, `sessions`, `subscriptions`, `ai_usage_ledger`, and user sync tables via `drizzle-kit generate`.
3. **`feat(server): enforce Valkey tier quotas & flip deterministic-first routes`** — Replace `server/src/rateLimit.ts` IP-only map with per-`userId` Redis/Valkey tier limits; run deterministic parsers before Gemini on constraint/voice/check-in routes.
4. **`feat(server): move meal photos to Cloudflare R2 presigned URLs`** — Replace `photo_blobs` / local disk in `server/src/services/photos.ts` with R2 + auth checks on `/v1/photos/:id` + 7–30 day expiry rule.
5. **`feat(billing): wire RevenueCat + Stripe/Razorpay webhooks`** — Sync entitlements into Postgres + Valkey cache.
6. **`feat(app): client image compression, auth flow, MMKV cloud sync & Sentry/PostHog`** — Wire login, funnel events (`04_unit_economics_90_day_launch_checklist.md`), and cross-device restore.
