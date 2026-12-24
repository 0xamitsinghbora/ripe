# Requirements Spec — Share Recipe to Ripe (Save & Suggest in Diet)

> **Status:** `Draft`
> **Issue(s):** `TBD` (log in `docs/issues/TRACKER.md` on approval)
> **Owner:** `TBD` · **Created:** `2026-12-24` · **Last Updated:** `2026-12-24`
> **Related Docs:** [HLD](./hld.md) · [LLD](./lld.md) · [Workout Spec](../share-workout-debunk/requirements.md) · [Future Idea: Video Debunk Plugin](../future-ideas/video-debunk-plugin.md)

---

## 1. Problem & Goal

- **Problem statement:** Users discover recipes on YouTube (including Shorts), Instagram (including Reels), TikTok, blogs, and WhatsApp forwards. Today Ripe has no OS share-sheet target — users must copy a link, open Ripe, navigate to Food → Craving → Import, and paste manually (`app/app/(mealPlan)/import.tsx`). Furthermore, Instagram Reels and YouTube Shorts rarely yield full recipe ingredients via simple HTML/oEmbed fetches (`fetchPublicRecipeSnippet`), and saved recipes (`lib/db/repositories/recipeRepository.ts`) are only surfaced as top-3 options in the manual Meal Swap sheet (`MealSwapSheet.tsx`) rather than actively suggested inside the user's diet plan.
- **Target user / segment:** Android & iOS Ripe users (both free Tier-3 India and paid Tier-1/global) who want to save social recipes once and actually see them recommended against their calorie, protein, budget, and dietary targets.
- **Proposed outcome:** From YouTube, YouTube Shorts, Instagram Reels, blogs, or any app's Share button, the user picks **Ripe → Save recipe**. Ripe opens directly to the recipe import review screen pre-populated with the shared URL/text, extracts a structured 1-serving recipe using an honest multi-tier intake ladder (never bypassing logins or anti-bot walls), validates macros via Ripe's food catalog, saves it locally (and optionally syncs to the account), and **proactively suggests saved recipes** inside diet planning, swaps, and quick-log slots when they fit the user's targets and dietary rules.
- **Out of scope:**
  - Scraping private accounts, logged-in feeds, DRM streams, or bypassing CAPTCHAs / anti-bot gates.
  - Downloading/storing third-party video files on Ripe servers or R2.
  - Social feed / public recipe marketplace or creator attribution payouts (existing `rateRecipe` stays as-is).
  - Automatic meal-plan mutation without user confirmation or opt-in toggle.
  - Workout saving/checking (covered in [share-workout-debunk](../share-workout-debunk/requirements.md)).
  - General video fact-checking / debunking — moved out of the mobile app to a future Gemini/ChatGPT/web plugin ([video-debunk-plugin.md](../future-ideas/video-debunk-plugin.md)).

---

## 2. Functional Requirements

| ID | Priority | Requirement | Affected Layer (`shared` / `server` / `lib` / `app`) |
| --- | --- | --- | --- |
| FR-1 | Must | Register Ripe as a native OS Share Sheet target on Android (`ACTION_SEND` for `text/plain`, `image/*`) and iOS (Share Extension handing off to the app via App Group + URL scheme `ripe://share`) and route recipe-intent shares to `app/app/(mealPlan)/import.tsx` via a shared intake module (`lib/share/`). | `app`, `lib` (+ native config) |
| FR-2 | Must | Support URL normalization for YouTube (`watch`, `youtu.be`, `shorts/`), Instagram (`reel/`, `reels/`, `p/`), TikTok, and generic HTTP(S) recipe blogs, plus raw shared text containing a URL + caption (e.g., `"Check out this recipe https://..."`). | `shared`, `lib`, `server` |
| FR-3 | Must | Extract recipe content using a compliant 3-tier intake ladder: (1) safe public metadata/oEmbed/JSON-LD `Recipe` schema/HTML text via `server/src/net/publicFetch.ts` (plus YouTube captions when publicly accessible via official/permitted endpoint); (2) caption/ingredients bundled in the OS share payload; (3) instant fallback UI showing the pasted caption box and optional "Pick screenshot of ingredients/caption" (image upload) when the platform hides text (common on Instagram Reels). | `server`, `lib`, `app` |
| FR-4 | Must | Clearly disclose **what source text was actually read** (e.g., "Read page recipe", "Read YouTube title only — paste the caption for exact amounts", "Read from your screenshot"). Never fabricate missing ingredients or claim to have watched an unseen video. | `shared`, `server`, `app` |
| FR-5 | Must | Resolve every ingredient through Ripe's deterministic food catalog (`server/src/food/`) for calories, protein, carbs, fat, fiber, and micronutrients, and show editable servings/grams and allergy/dietary conflict warnings (`vegetarian`, `vegan`, `eggetarian`, `jain`, user allergies) before saving. | `server`, `lib`, `app` |
| FR-6 | Must | Persist saved recipe in `lib/db/repositories/recipeRepository.ts` with extended metadata (`sourceUrl`, `sourcePlatform`, `mealTypes`, `dietTags`, `allergens`, `cookMinutes`, `costEstimateInr`, `extractionBasis`, `includeInDiet`), keeping full backward compatibility with existing MMKV `recipes` entries and deduplicating by canonical URL / `catalogId`. | `shared`, `lib` |
| FR-7 | Must | **Suggest saved recipes in diet:** When generating a meal plan (`POST /v1/plans/meal`), accept an optional bounded list of user saved recipes (`savedRecipes`, max 30) that pass the user's hard filters (dietary preference, allergies, fasting, kitchen equipment, budget), and score them with a configurable boost so fitting recipes appear naturally in the plan without exceeding `MAX_WEEK_REPEATS` or calorie/macro tolerance. | `shared`, `server`, `lib` |
| FR-8 | Must | Surface fitting saved recipes in `MealSwapSheet.tsx` (expanded beyond top 3 to show all matching slot recipes with fit badges like "Fits today · +28 g protein" / "Saved from Reels"), in `DietEmpty.tsx`, and via an "Include my saved recipes" toggle on `app/app/(mealPlan)/generate.tsx` (default: ON). | `lib`, `app` |
| FR-9 | Must | Allow one-tap handoff from the share intake chooser if the user realizes the shared link is actually a workout ([share-workout-debunk](../share-workout-debunk/requirements.md)). | `app`, `lib` |
| FR-10 | Should | Include a lightweight **health/goal fit note** on the saved recipe preview (e.g., high protein vs. calorie-dense, added sugar/sodium flag, quick swap suggestions like "Swap cream for hung curd to save ~140 kcal") computed deterministically where possible. | `shared`, `server`, `app` |
| FR-11 | Should | Sync saved recipes across the user's devices via `user_sync_state` (respecting existing payload-size caps and signed-in-only sync). | `shared`, `server`, `lib` |
| FR-12 | Must | Offline / degraded handling: If offline when sharing a link, queue the shared URL + caption locally in MMKV (`shared_inbox_queue`) and show a calm banner on the Food tab ("1 shared recipe waiting — tap when back online"). | `lib`, `app` |

### User Flows & Edge Cases
- **Happy path (YouTube Short / Blog):** User taps Share → Ripe → chooses "Save recipe" (or auto-routed if URL matches recipe intent). Ripe extracts recipe from JSON-LD / public caption, resolves macros from food catalog, flags e.g. "Needs 25 min · 420 kcal · 32 g protein · Vegetarian", user checks amounts and taps **Save recipe**. Next time the user opens Meal Swap or generates/regenerates a diet plan, the recipe is suggested in a matching lunch/dinner slot.
- **Happy path (Instagram Reel blocked from server fetch):** Server returns `sourceBasis: "insufficient_text"` with status `200` (not a cryptic crash). App immediately highlights "Instagram hides Reel captions from apps. Paste the caption or add a screenshot of the ingredients." User pastes/picks screenshot → recipe extracted & saved.
- **Duplicate share:** Sharing the same canonical YouTube/Instagram/blog URL again opens the existing saved recipe with options to **View saved**, **Re-read**, or **Swap into today's plan**.
- **Diet conflict:** User is `jain` or allergic to `peanut` and shares a recipe with garlic or peanut butter → explicit inline warning before saving; never auto-suggested by `POST /v1/plans/meal` while the conflict remains.
- **Entitlement & quota behavior:**
  - Public deterministic JSON-LD `Recipe` parsing and line-by-line ingredient parsing (`parseLinesToIngredients`): free for everyone, no Gemini call.
  - AI extraction from unstructured caption / transcript / screenshot: consumes `beforeAiCall` quota (free Tier-3 daily / Tier-1 lifetime when allowed; Pro gated under `EVERYONE_PRO=false` in prod, matching existing `/v1/recipes/import-url` policy).
  - Suggesting already-saved recipes in `POST /v1/plans/meal` and `MealSwapSheet`: **100% deterministic, zero AI cost, free for all users**.

---

## 3. Non-Functional Requirements (NFRs)

Reference baseline targets in [`docs/architecture/HLD.md`](../../architecture/HLD.md) (100k MAU).

| Category | Target / Constraint | Notes |
| --- | --- | --- |
| **Scale** | Up to 100k MAU; peak share bursts in evening meal-prep window (17:00–22:00 IST) | Deduped by canonical URL/video ID in Valkey + Postgres `lookup_cache` |
| **Latency** | Share-to-screen handoff `< 400 ms` · Deterministic JSON-LD/cache hit p95 `< 300 ms` · AI caption/screenshot extraction p95 `< 4.5 s` · `POST /v1/plans/meal` with `savedRecipes` p95 `< 200 ms` | |
| **Availability** | Graceful degradation when Instagram/YouTube blocks fetch, Gemini is down, or user is offline | Local queue + paste-ingredients deterministic fallback |
| **AI Cost Budget** | `0` tokens for cached URLs, JSON-LD `Recipe` pages, and line-by-line paste; `<= 1,500` input / `<= 1,000` output tokens (`DEFAULT_MODEL`, `thinking: "minimal"`) on cache miss; screenshots use `mediaResolution: "medium"` (~560 tokens/image) | Shared cache keyed by canonical URL/video ID prevents repeat model spend across users |
| **Performance (Mobile)** | Share handoff must work from cold start without blocking splash screen; keep `recipeRepository` MMKV reads O(n) for typical `< 200` recipes | |
| **Observability** | Consent-gated PostHog events: `share_received`, `recipe_import_started`, `recipe_import_completed` (`source_platform`, `extraction_basis`, `cache_hit`), `recipe_saved`, `recipe_suggested_in_plan`, `recipe_swapped_from_saved` | Sentry tags: `platform`, `extraction_basis` (no raw private caption PII in Sentry) |

---

## 4. Business Constraints

- **Monetization / tier gating:** Preserves existing `/v1/recipes/import-url` Pro/quota policy (`EVERYONE_PRO=false` in prod, `true` in dev only). Deterministic JSON-LD + manual paste + diet-plan inclusion of saved recipes remain free to maximize retention.
- **Regional / cultural rules:** Indian household units (`katori`, `roti`, `tbsp`), regional dietary safety (`veg`, `vegan`, `eggetarian`, `jain`), allergen flags, INR cost estimation.
- **Platform parity:** Android (`ACTION_SEND`) and iOS (Share Extension). **Local-only Android verification** over ADB (no Expo cloud simulators).
- **Dependencies:** Native share-sheet integration likely requires either a new npm dependency (e.g., `expo-share-intent`) OR a small custom Expo config plugin. **No dependency may be added before explicit human approval** (`.ai/SECURITY.md`).

---

## 5. Security & Safety Requirements

- [ ] **Auth & authorization:** `POST /v1/recipes/import-url` and any screenshot upload require auth when `AUTH_REQUIRED=true`. Shared cache entries hold **only** normalized public recipe data (no user ID, notes, or private screenshots).
- [ ] **Rate limiting & AI quota:** `beforeAiCall` (IP limit → global daily budget `AI_DAILY_GLOBAL_LIMIT` → per-user `TIER_QUOTAS`). Deterministic `POST /v1/plans/meal` stays under `planLimit` (60/hr/IP).
- [ ] **SSRF & input bounds:** Every outbound fetch of a user-shared URL MUST use `server/src/net/publicFetch.ts` (private/link-local/metadata/IPv4-mapped IPv6 blocking, pinned DNS, max 3 redirects, byte cap, HTML/text content-type check). Zod caps: URL `<= 2048` chars, `rawText <= 6000` chars, `savedRecipes <= 30` items, screenshot `<= 4 MB`.
- [ ] **Prompt-injection defenses:** Wrap scraped HTML, captions, transcripts, and OCR text in strict untrusted-data delimiters inside user content (never `systemInstruction`). Validate all Gemini outputs with JSON schema + defensive parsers + catalog macro lookup.
- [ ] **Platform ToS & anti-bot compliance:** Never bypass logins, CAPTCHAs, paywalls, or anti-bot walls.
- [ ] **Secrets & permissions:** No new sensitive permissions beyond OS share target declaration; document any optional YouTube Data API key in `server/.env.example` (no secret in app bundle).
- [ ] **UI compliance:** Plus Jakarta Sans only, one ink `accent` CTA per screen, semantic color families via `useColorFamily`, no hard-coded hex/rgb, no gradients, no `✦` AI sparkles.

---

## 6. Measurable Success Criteria

| Metric | Baseline | Target | Measurement Source |
| --- | --- | --- | --- |
| Share-to-saved-recipe completion rate | N/A (clipboard-only today) | `>= 55%` of valid recipe shares | PostHog funnel |
| Cache / deterministic hit rate (no Gemini call) | `~0%` on social URLs | `>= 45%` across blogs + popular viral recipes | Server logs / `ai_usage_ledger` |
| Recipe suggestion adoption in diet plans/swaps | Swap sheet top-3 only | `>= 25%` of users with `>= 3` saved recipes log one from plan/swap per week | PostHog |
| Unreadable social URL graceful recovery rate | Error toast only | `>= 40%` paste/screenshot recovery | PostHog |
| Prompt-injection eval pass rate | N/A | `100%` pass on `evals/` live Gemini suite | `npm run eval:llm` |

---

## 7. Open Questions

- [ ] **Share-sheet integration approach (Owner + Tech Lead, before LLD sign-off):** Approve adding `expo-share-intent` vs. authoring a custom minimal Expo config plugin (Android `ACTION_SEND` + iOS Share Extension App Group)?
- [ ] **YouTube captions source:** Should Ripe support an official YouTube API / licensed transcript provider for public Shorts descriptions/captions, or launch with oEmbed + share-text + screenshot fallback first?
- [ ] **Saved recipe sync:** Should saved recipes be added to `user_sync_state` in v1 or remain local-only MMKV until v1.1?
- [ ] **Auto-classification vs. chooser:** When a user shares a link to Ripe, keep the fast 2-option sheet (*Save recipe · Check & save workout*) or auto-route based on keywords?

---

## 8. Human Validation (Mandatory Before HLD / Implementation)

> **Hard gate:** Do **not** begin implementation or write application code until a human signs off below.

- **Reviewer:** `<name>`
- **Decision:** `[ ] Approved` · `[ ] Approved with changes` · `[ ] Needs revision`
- **Date:** `YYYY-MM-DD`
- **Notes / Constraints Confirmed:** `<comments>`
