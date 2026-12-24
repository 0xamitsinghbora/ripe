# High-Level Design (HLD) — Share Recipe to Ripe (Save & Suggest in Diet)

> **Status:** `Draft`
> **Requirements Spec:** [requirements.md](./requirements.md)
> **Issue(s):** `TBD`
> **Owner:** `TBD` · **Created:** `2026-12-24` · **Last Updated:** `2026-12-24`

---

## 1. Context & Scope

- **Summary:** Adds a shared OS share-sheet intake layer (`lib/share/`) used across all three share specs, upgrades `POST /v1/recipes/import-url` with canonical URL normalization, JSON-LD `Recipe` parsing, explicit `sourceBasis` honesty metadata, and optional screenshot extraction, extends `recipeRepository` with diet metadata, and teaches the deterministic meal-plan engine (`POST /v1/plans/meal` + `mealEngineScoring.ts`) to include qualifying saved recipes. Covers FR-1 through FR-12.
- **Non-goals:** Video downloading/transcoding, bypassing Instagram/TikTok auth or anti-bot protections, public social recipe feeds, or rewriting the core deterministic solver.

---

## 2. System Architecture & Component Boundaries

```mermaid
flowchart LR
    OS["OS Share Sheet\n(YouTube / IG / TikTok / Browser)"] --> Intake["Shared Intake\n(lib/share/ + app/app/(share)/)"]
    Intake -->|"Recipe intent"| ImportUI["Import Screen\n(app/app/(mealPlan)/import.tsx)"]
    Intake -.->|"Handoff"| Other["Workout / Video Debunk"]
    ImportUI --> Lib["lib/mealPlan/ + lib/share/"]
    Lib --> MMKV[("MMKV\nrecipes + shared_inbox_queue")]
    Lib --> API["lib/api/client.ts"]
    API --> Route["POST /v1/recipes/import-url\nPOST /v1/plans/meal"]
    Route --> Net["publicFetch.ts (SSRF-safe)\n+ Canonicalizer"]
    Route --> Svc["services/recipes.ts\n+ JSON-LD parser"]
    Route --> Engine["plans/engine/mealEngine*.ts\n(deterministic)"]
    Svc --> Cache[("Valkey / lookup_cache")]
    Svc --> Food["food/ (FDC + India tables)"]
    Svc -.->|"Cache & JSON-LD miss only"| AI["Gemini API\n(DEFAULT_MODEL)"]
```

| Component / Folder | Responsibility | Allowed Dependencies | Forbidden Dependencies |
| --- | --- | --- | --- |
| `shared/share/` | Pure URL canonicalization, platform detection (YouTube/Shorts/IG Reel/TikTok/blog), intent hint keywords | Pure TS only | React, RN, Expo, Node built-ins |
| `shared/api.ts` | Extended `RecipeImportUrlRequest/Response` (`sourceBasis`, `platform`, `imageBase64` / `photoId`), `SavedRecipeCandidate` on `MealPlanRequest` | Pure TS only | Framework/Node imports |
| `server/src/net/` | SSRF-safe public fetching (`publicFetch.ts`), optional official YouTube metadata helper | Node `http`/`https`/`dns` | Direct DB/UI |
| `server/src/services/recipes.ts` & `recipeHelpers.ts` | 3-tier extraction ladder, JSON-LD `Recipe` parser, food catalog resolution, allergen/diet tagging, shared caching | `shared/`, `server/src/` | `lib/`, `app/`, `components/` |
| `server/src/plans/engine/` | Hard-filter + soft-score injection of `savedRecipes` into deterministic 1- or 7-day meal plans | `shared/`, `server/src/plans/` | Gemini calls |
| `lib/share/` | Native share payload reader, offline queue, routing helper to Recipe / Workout / Video flows | `shared/`, `lib/storage/`, `expo-linking` | JSX, `server/` |
| `lib/db/repositories/recipeRepository.ts` | Extended `Recipe` schema + backward-compatible MMKV read/write + `toSavedRecipeCandidate` mapper | `shared/`, `lib/storage/mmkv.ts` | UI components |
| `app/app/(share)/` & `app/app/(mealPlan)/import.tsx` | Thin share chooser modal & recipe review/edit/save screen | `components/ui/`, `lib/` | Raw `fetch`, direct MMKV, business logic |

---

## 3. Data Flow

### Online Flow — Save Recipe
1. User shares a YouTube Short, Instagram Reel, or blog link (optionally with caption text or screenshot) to Ripe.
2. OS invokes `ripe://share` (iOS Share Extension App Group handoff or Android `ACTION_SEND` intent). `lib/share/` parses the payload immediately without blocking app bootstrap.
3. User confirms intent in the fast chooser sheet (or lands directly on `import.tsx` if routed from Food tab / recipe hint).
4. Client sends `POST /v1/recipes/import-url` via `lib/api/client.ts` with `{ url, rawText?, image? }`.
5. Server canonicalizes the URL (strips tracking params like `utm_*`, `igsh`, `si`, normalizes `youtu.be/` & `shorts/` to a stable video ID) and checks Valkey / `lookup_cache`.
6. **Cache miss:**
   - **Tier 1 (public structured):** Fetch public page via `publicFetch.ts`. Extract `<script type="application/ld+json">` `@type: "Recipe"` first (zero AI cost if complete!), else `<title>` / `og:description` / body snippet. For YouTube URLs, fetch public oEmbed title/author (and description/captions only if permitted official API key is configured).
   - **Tier 2 (shared caption/text):** Combine with `rawText` from OS share payload.
   - **Tier 3 (screenshot/insufficient text):** If text is insufficient (e.g., IG Reel login wall) and no image/caption was supplied, return HTTP `200` with `{ status: "needs_input", sourceBasis: "insufficient_text", platform, canonicalUrl }` so the UI smoothly opens the caption box + screenshot picker without showing an error crash.
7. If sufficient text or screenshot is present (and `allowModel` is true), call Gemini (`DEFAULT_MODEL`, `thinking: "minimal"`, `mediaResolution: "medium"` for image) with strict untrusted-data framing and JSON schema.
8. Resolve every extracted ingredient against `server/src/food/` (FDC + India tables) so nutrition numbers are never hallucinated. Attach `allergens`, `dietTags`, `mealTypes`, `cookMinutes`, `costEstimateInr`, and deterministic swap tips.
9. Cache normalized public recipe by canonical key (only when produced from structured JSON-LD or successful AI extraction — never cache `needs_input` or error fallbacks).
10. User reviews amounts, edits servings/meal slots, and taps **Save recipe** → saved to MMKV `recipeRepository`.

### Online Flow — Suggest in Diet
1. When generating a meal plan (`generate.tsx`), if "Include my saved recipes" is ON (default), the client filters local `recipes` where `includeInDiet !== false` and sends up to 30 compact `SavedRecipeCandidate` entries in `POST /v1/plans/meal`.
2. `mealEngineRequest.ts` validates and runs hard filters (dietary preference, allergies, Jain/fasting rules, equipment, budget cap).
3. `mealEngineScoring.ts` scores eligible saved recipes with a positive `savedRecipe` boost (bounded so variety rules `MAX_WEEK_REPEATS` and macro/fiber targets still win).
4. In `MealSwapSheet.tsx`, all compatible saved recipes for the target slot appear under a dedicated "Your saved recipes" section with a deterministic fit label.

### Offline / Degraded Flow
- If offline when a share arrives, `lib/share/shareQueue.ts` persists `{ id, url, rawText, localImageUri?, receivedAt }` in MMKV (`shared_inbox_queue`, capped at 20 items, oldest evicted) and surfaces a quiet card on the Food tab.
- When Gemini is unavailable or user is on free tier without AI quota, structured JSON-LD recipes and pasted line-by-line ingredients still work deterministically.

---

## 4. Scalability & Bottlenecks (Target: 100k MAU)

- **Expected traffic & burst profile:** Evening dinner/prep spikes (17:00–22:00 IST); viral Shorts/Reels create heavy read skew on identical video IDs.
- **Caching & deduplication:** Canonical URL / video ID keys (`recipe-import:v2:<platform>:<canonicalId>`) mean a viral Reel shared by 10,000 users triggers **1** upstream fetch + **1** Gemini call via `coalesceLookup` single-flight locking.
- **Database load:** Zero new hot tables needed in v1 (reuses Valkey + `lookup_cache` and optional `user_sync_state` jsonb cap).
- **AI cost & latency:** JSON-LD `Recipe` pages bypass Gemini completely. Cache hits return in `< 50 ms`. Screenshots are client-resized to max `1280 px` JPEG before upload (`<= 4 MB` cap).
- **Bottleneck — Instagram/TikTok blocking:** Expected and handled by design via HTTP `200` `needs_input` response + instant caption/screenshot fallback (no slow retry loops against blocked hosts).
- **Bottleneck — `POST /v1/plans/meal` payload size:** Capped at 30 saved recipes (`~12 KB` max), keeping meal plan p95 `< 200 ms`.

---

## 5. Dev vs. Prod Pipeline & Rollout Plan

- **Dev environment:** Local Docker (`postgres`, `valkey`, `s3`), `EVERYONE_PRO=true`, scripted AI server (`npm run e2e:server`) for Maestro flows; live Gemini evals via `npm run eval:llm`.
- **Prod environment:** Coolify on Hetzner VPS + Cloudflare R2 + `AUTH_REQUIRED=true` + `EVERYONE_PRO=false` + `VALKEY_URL` + `AI_DAILY_GLOBAL_LIMIT`.
- **OTA / Native compatibility:** Registering the OS share extension/intent filter **changes native code / Expo runtime fingerprint**, so it requires a new Android/iOS store binary build (not OTA-only). Existing older binaries remain compatible because new API fields on `import-url` and `plans/meal` are strictly optional.
- **Rollback plan:** Server feature flag `SHARE_IMPORT_SCREENSHOT_ENABLED=false` disables screenshot extraction while keeping URL/JSON-LD/caption import live. Client can hide the "Include my saved recipes" injection flag if scoring regressions appear.

---

## 6. Trade-Offs Considered

| Option | Pros | Cons | Decision |
| --- | --- | --- | --- |
| Third-party scraper / headless browser for IG & TikTok | Could read some gated pages | Violates platform ToS, fragile against anti-bot/CAPTCHAs, expensive memory/proxies, slow p95 | **Rejected** |
| Native OS Share Sheet (`ACTION_SEND` + iOS Share Extension) | True 1-tap "Share to Ripe" from YouTube/IG/TikTok | Requires native rebuild + dependency/plugin approval | **Chosen** (pending dependency ADR) |
| Clipboard-only (status quo) | Zero native changes | High friction, loses captions bundled in share intents | **Rejected** (kept as secondary fallback) |
| Put saved recipes in `POST /v1/plans/meal` request payload (max 30) | Works immediately for signed-out & local-first users, zero new DB table | Slightly larger request body (`<= 12 KB`), capped at 30 | **Chosen** |
| Store recipes in new Postgres `user_recipes` table in v1 | Unlimited server-side recipes | Extra schema/migration/authz surface before validating demand | **Deferred to v1.1** |

---

## 7. Architecture Decision Records (ADRs)

### ADR-001: Shared `lib/share/` Intake Module Across All 3 Share Features
- **Context:** Recipe saving, workout debunking, and video debunking all need the same OS share-sheet plumbing, URL canonicalizer, and offline queue.
- **Decision:** Build one `shared/share/` + `lib/share/` + `app/app/(share)/` intake layer reused by all three specs rather than creating parallel native extensions or intent handlers.
- **Consequences:** Single native rebuild, consistent UX and security posture; chooser screen adds 1 tap unless the user arrives directly from a feature screen.

### ADR-002: Honest `needs_input` Status Instead of Failing or Scraping
- **Context:** Instagram Reels and TikTok routinely strip captions from unauthenticated datacenter requests.
- **Decision:** Never throw a 500 or attempt anti-bot evasion. Return HTTP `200` with `status: "needs_input"` and exact `sourceBasis`, prompting the user to paste the caption or pick a screenshot.
- **Consequences:** Predictable UX, zero legal/ToS exposure, lower tail latency.

---

## 8. Security & Verification Strategy

- **Threat model:** SSRF via shortened/redirecting URLs (mitigated by `publicFetch.ts` DNS pinning + hop limit 3), prompt injection in recipe blogs/captions/screenshots (delimited untrusted content + JSON schema + food-table grounding), quota abuse on screenshots (`beforeAiCall` + image byte cap), cross-user cache poisoning (cache only normalized public recipes, never user-specific overrides).
- **Verification plan:** Unit tests for URL canonicalization, JSON-LD parsing, `recipeRepository` extensions, and `mealEngineScoring` saved-recipe boost; server integration tests for SSRF rejection & `needs_input` contract; live Gemini evals (`evals/`) including prompt-injection cases; Maestro E2E via scripted server; local Android ADB screenshot inspection.

---

## 9. Human Review Sign-Off

- **Reviewer:** `<name>` · **Date:** `YYYY-MM-DD` · **Decision:** `[ ] Approved` · `[ ] Revise`
