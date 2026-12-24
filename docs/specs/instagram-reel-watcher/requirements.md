# Requirements Spec — Instagram Reel & Post Watcher (Zero-Friction Share)

> **Status:** `Implemented`
> **Issue(s):** `TBD` (log in `docs/issues/TRACKER.md` on approval)
> **Owner:** `TBD` · **Created:** `2026-12-24` · **Last Updated:** `2026-12-24`
> **Related Docs:** [HLD](./hld.md) · [LLD](./lld.md) · [Recipe Spec](../share-recipe-suggest/requirements.md) · [Workout Spec](../share-workout-debunk/requirements.md)

---

## 1. Problem & Goal

- **Problem statement:** Today Ripe accepts Android `ACTION_SEND` shares (`plugins/withAndroidShareTarget.js`) and handles YouTube / YouTube Shorts natively by passing the public URL to Gemini (`server/src/services/videoMedia.ts`). However, when a user shares an **Instagram Reel or Post** (`instagram.com/reel/...`, `/reels/...`, `/p/...`, `/tv/...`), two friction points break the experience:
  1. `server/src/services/publicContent.ts` only fetches raw HTML for `og:description`, which Instagram usually blocks behind a login shell — returning `status: "needs_input"` and forcing the user to manually copy/paste the caption.
  2. `app/app/(share)/intake.tsx` always stops on a chooser (*"What is this? Save recipe / Check & save workout"*) even when the user just wants *"tap Share to Ripe → done"*.
- **Target user / segment:** Android & iOS Ripe users discovering recipes and workouts on public Instagram Reels and Posts (single-image, video, and carousel posts).
- **Proposed outcome:** User sees a public recipe or workout Reel/Post on Instagram → taps **Share → Ripe** → Ripe checks its global shortcode cache first, otherwise extracts the **public** video (`.mp4`) / image(s) (`.jpg`) + caption (using an on-device **Maglev-style** extractor on the user's own IP with **zero new npm dependencies** via existing `react-native-webview` + `expo-file-system`, and an optional server-side public embed pre-check inspired by `fastvideosave.net`), sends the ephemeral media to Gemini to **watch/read and auto-classify (`recipe` vs. `workout`)**, immediately deletes the media, caches only the structured JSON by Instagram shortcode, and opens the pre-filled **Save Recipe** or **Check & Save Workout** review screen.
- **Out of scope:**
  - Private Instagram accounts, Stories requiring login, or asking users to sign into Instagram inside Ripe.
  - Bypassing CAPTCHAs, "verify you are human" challenges, anti-bot gates, or DRM.
  - Bundling `yt-dlp`/Python/FFmpeg binaries inside the APK (adds ~50+ MB and breaks iOS).
  - Permanently storing or re-hosting third-party Instagram videos or photos on Ripe servers / R2.
  - Auto-saving meals/workouts silently into the user's plan without showing the review/safety screen first.

---

## 2. Functional Requirements

| ID | Priority | Requirement | Affected Layer (`shared` / `server` / `lib` / `app`) |
| --- | --- | --- | --- |
| FR-1 | Must | **Global shortcode cache check first:** On receiving an Instagram `/reel/`, `/reels/`, `/p/`, or `/tv/` URL, call the server cache lookup by `instagram:<shortcode>` (`POST /v1/share/instagram/lookup`) before fetching media or invoking Gemini. On cache hit, return structured recipe/workout + detected intent instantly (`< 150 ms`, `0` AI tokens). | `shared`, `server`, `lib`, `app` |
| FR-2 | Must | **Compliant 3-tier public media extraction (no login, no anti-bot bypass):** (1) Optional fast server-side public `/embed/captioned/` fetch via `server/src/net/publicFetch.ts` (strict allowlist for `instagram.com` + Meta CDN if media fetched server-side); (2) **On-device** public embed resolver using already-installed `react-native-webview` + `expo-file-system` running on the user's own residential/mobile IP (avoids datacenter IP blocks like Hetzner); (3) Optional opt-in `IG_EXTRACTOR_URL` env hook (future self-hosted adapter, unset by default). | `server`, `lib`, `components` |
| FR-3 | Must | **Support Reels, Video Posts, Single Image Posts, and Carousels:** Extract `.mp4` for Reels/video posts (capped at `<= 18 MB` / `<= 90 s`) or up to 6 resized `.jpg`/`.webp` images for photo/carousel posts, plus any publicly visible caption text. | `lib`, `server` |
| FR-4 | Must | **Watch & auto-classify in one Gemini call:** New endpoint `POST /v1/share/instagram/analyze` uploads the ephemeral media (video via Gemini Files API with immediate `delete` in `finally`; images via `inlineData`), watches frames + audio + on-screen text + caption, classifies `kind: "recipe" | "workout" | "neither"`, and extracts the full structured recipe or workout in a **single** model call. | `shared`, `server` |
| FR-5 | Must | **Zero-friction share-to-screen routing:** From `app/app/(share)/intake.tsx`, when an Instagram URL arrives: show a calm single-screen watcher state (*"Watching Reel…"*) with instant cancel/manual override (*"Switch to paste caption"*). On success, `router.replace` straight into `app/app/(mealPlan)/import.tsx` (recipe) or `app/app/(workout)/import.tsx` (workout) pre-populated with extracted data + fit/safety audit and a 1-tap *"Wrong type? Switch"* link. | `app`, `lib` |
| FR-6 | Must | **Honest source disclosure:** Add `"instagram_video"` and `"instagram_carousel"` to `RecipeExtractionBasis` in `shared/api.ts` and display *"Watched Instagram Reel"* or *"Read Instagram post"* (or *"Read caption only"* if only text was available). Never claim to have watched a video that failed to load. | `shared`, `server`, `app` |
| FR-7 | Must | **Ephemeral media lifecycle (zero retention):** Delete uploaded temporary video/image bytes from server disk/RAM and from Gemini Files API (`ai.files.delete`) in a `finally` block immediately after analysis finishes (or fails). Cache **only** the tenant-neutral structured extraction JSON and canonical URL (`https://www.instagram.com/reel/<shortcode>/`). | `server` |
| FR-8 | Must | **Graceful fallback on private/deleted/blocked posts:** If extraction fails because the post is private, deleted, exceeds size/duration caps, or Instagram serves a login/challenge gate, stop immediately (never attempt to bypass) and show the existing paste-caption / screenshot picker fallback with a clear plain-English message. | `lib`, `app`, `server` |
| FR-9 | Must | **Separate public extraction from personal audits:** Never store user allergies, dietary preference, injuries, or pain history inside the global shortcode cache. Re-run deterministic `auditRecipeFit` / `auditWorkout` + food-catalog nutrition linking per user after cache hit or extraction. | `shared`, `server`, `lib` |
| FR-10 | Should | **iOS Share Extension parity:** Document and track follow-up native iOS Share Extension (since `plugins/withAndroidShareTarget.js` is currently Android-only). Keep `lib/share/` + `app/app/(share)/intake.tsx` platform-agnostic so iOS drops straight in. | `plugins`, `lib` |
| FR-11 | Must | **Offline queue:** If offline when sharing an Instagram Reel, enqueue to `shared_inbox_queue` (existing `lib/share/shareQueue.ts`) and surface a calm banner to process when back online. | `lib`, `app` |

### User Flows & Edge Cases
- **Happy path (viral recipe Reel, cache miss):** User taps Instagram **Share → Ripe** → *"Watching Reel…"* (cache miss → on-device embed extracts `.mp4` + caption → uploads ephemeral `.mp4` → Gemini watches video + classifies `recipe` → server deletes `.mp4` & caches structured JSON under `instagram:<code>`) → lands directly on **Import Recipe** screen with ingredients, food-catalog macros, diet-fit card, and **Save recipe** CTA.
- **Happy path (viral workout Reel, cache hit):** Second Ripe user shares the same Reel → cache hit returns `workout` JSON in `< 150 ms` → `0` media download, `0` Gemini tokens → lands directly on **Import Workout** screen with personalized injury/volume audit!
- **Happy path (carousel recipe post):** On-device extractor collects 3 slide images + caption → uploads resized images → Gemini reads slide text + ingredients → routes to **Import Recipe**.
- **Ambiguous / non-fitness Reel (`kind: "neither"`):** Returns calm state *"Didn't spot a recipe or workout in this post"* with buttons to **Try as recipe**, **Try as workout**, or **Paste caption**.
- **Long/oversized Reel (`> 18 MB` or `> 90 s`):** Client skips downloading full video and falls back to caption + cover image + *"This Reel is too long to watch automatically — paste the caption or ingredients."*
- **Private / login-walled / CAPTCHA Reel:** Detected immediately → zero retries, zero bypass attempts → calm fallback to caption paste / screenshot picker.
- **Duplicate share by same user:** Offers *View saved*, *Re-watch*, or *Swap into today's plan / Start now*.
- **Entitlement & quota behavior:**
  - Global cache hits (`instagram:<shortcode>`): **free for all users** (`0` AI cost).
  - Uncached AI video/carousel watching: flows through `beforeAiCall` (IP limit → global daily AI budget `AI_DAILY_GLOBAL_LIMIT` → per-user `TIER_QUOTAS`; Pro gated when `EVERYONE_PRO=false` in prod, `EVERYONE_PRO=true` in dev only).
  - Deterministic nutrition/workout audit after extraction: **free for all users**.

---

## 3. Non-Functional Requirements (NFRs)

Reference baseline targets in [`docs/architecture/HLD.md`](../../architecture/HLD.md) (100k MAU).

| Category | Target / Constraint | Notes |
| --- | --- | --- |
| **Scale** | Up to 100k MAU; bursty evening shares (18:00–23:00 IST) | Shortcode cache collapses viral Reels to **1 Gemini call total** across all users |
| **Latency** | Cache hit p95 `< 200 ms` · On-device extract + download p95 `< 6 s` on 4G · Gemini Files API watch + JSON p95 `< 15 s` (images `< 4.5 s`) | Progress states update clearly (*Finding Reel → Watching → Checking fit*) |
| **Availability** | Graceful degradation to caption/screenshot paste whenever Instagram changes embed markup or blocks a request | Feature never crashes share intake |
| **AI Cost Budget** | `0` tokens on cache hit. Video at `mediaResolution: "low"` (~263 video + ~32 audio tokens/sec): 30 s Reel ≈ `~9k` input tokens, 60 s Reel ≈ `~18k` input tokens (`DEFAULT_MODEL`, `thinking: "minimal"`). Carousel images at `mediaResolution: "medium"` (~560 tokens/image) | Hard caps: `<= 18 MB` video, `<= 90 s` duration, `<= 6` images (`<= 2 MB` each). Global daily circuit breaker `AI_DAILY_GLOBAL_LIMIT` enforced |
| **Server Memory / Concurrency** | Separate video upload bulkhead (`MAX_CONCURRENT_VIDEO_UPLOADS = 3` per worker) + stream to temp file (never hold 18 MB video buffers in heap) | Protects `MAX_CONCURRENT_UPLOADS = 8` for meal photos |
| **Observability** | Consent-gated PostHog events: `ig_watch_started`, `ig_watch_resolved` (`tier: cache|server_embed|device_webview|extractor_api`, `media_type`), `ig_watch_classified` (`kind`), `ig_watch_fallback` (`reason`) | Sentry tags: `tier`, `media_type`, `reason` (never log raw captions, cookies, or CDN URLs) |

---

## 4. Business Constraints

- **Monetization / tier gating:** Cache hits are free (growth/retention viral loop!). Uncached video watching uses `beforeAiCall` + Pro gate (`EVERYONE_PRO=false` in prod, `true` in dev only).
- **Legal / ToS / Copyright:** Public posts only. No Instagram login/credential collection. Zero permanent video/image storage (ephemeral processing only). Always display creator link (`canonicalUrl`).
- **Platform parity:** Android share target already exists (`plugins/withAndroidShareTarget.js`). On-device WebView extractor works on **both Android and iOS** once iOS Share Extension lands. Local-only Android verification over ADB (no Expo cloud simulators).
- **Dependencies:** **Zero new npm dependencies** for the recommended hybrid design (reuses already-installed `react-native-webview`, `expo-file-system`, and `@google/genai`). Any alternative (e.g., native `youtubedl-android` or third-party paid scraping API) requires explicit human approval.

---

## 5. Security & Safety Requirements

- [ ] **Auth & authorization:** `/v1/share/instagram/lookup` and `/v1/share/instagram/analyze` require auth when `AUTH_REQUIRED=true`. No user-specific data stored in global shortcode cache.
- [ ] **Rate limiting & AI quota:** `beforeAiCall` enforces IP limit, global daily budget (`AI_DAILY_GLOBAL_LIMIT`), and per-user `TIER_QUOTAS` on cache misses only. Dedicated video upload concurrency bulkhead (`3` concurrent per worker) + `bodyLimit`.
- [ ] **SSRF & CDN allowlisting:** Server-side public fetch goes through `server/src/net/publicFetch.ts`. If server downloads media from an embed URL, restrict host strictly to `*.cdninstagram.com` / `*.fbcdn.net`, HTTPS only, pinned DNS, max 3 redirects, max `18 MB`, `Content-Type: video/mp4` or `image/*`, and magic-byte verification (`ftyp` for MP4, JPEG/PNG/WebP headers).
- [ ] **On-device WebView hardening:** Ephemeral incognito WebView (`incognito`, `thirdPartyCookiesEnabled={false}`, `sharedCookiesEnabled={false}`, `javaScriptCanOpenWindowsAutomatically={false}`, strict `onShouldStartLoadWithRequest` host allowlist for `instagram.com`, `cdninstagram.com`, `fbcdn.net`). Never exposes cookies, auth tokens, or Ripe app storage.
- [ ] **Untrusted content / prompt-injection defense:** Instagram captions, on-screen text, and spoken audio wrapped in `<untrusted_instagram_source>` inside user content only (never `systemInstruction`). Gemini output strictly validated via JSON schema + canonical food/exercise catalog lookup.
- [ ] **Anti-bot & login wall compliance:** Immediately abort and return `needs_input` on login redirect, checkpoint, CAPTCHA, or challenge page — never attempt to solve or bypass.
- [ ] **Secrets handling:** Optional `IG_EXTRACTOR_URL` / `IG_EXTRACTOR_TOKEN` documented in `server/.env.example` only; zero Instagram secrets or API keys in app bundle.
- [ ] **UI compliance:** Plus Jakarta Sans only, one ink `accent` CTA per screen, semantic color families (`useColorFamily`), no hard-coded hex/rgb, no gradients, no `✦` AI sparkles.

---

## 6. Measurable Success Criteria

| Metric | Baseline | Target | Measurement Source |
| --- | --- | --- | --- |
| IG Share → extracted recipe/workout success rate (public Reels) | `~0%` (mostly `needs_input`) | `>= 75%` end-to-end | PostHog funnel |
| Viral Reel global cache hit rate | `0%` | `>= 40%` after launch ramp | Server logs |
| Share-to-review-screen completion (no manual paste needed) | N/A | `>= 65%` of valid shares | PostHog |
| Ephemeral media leak rate (files left on disk / Gemini Files API) | N/A | `0` | Server temp dir check + audit log |
| Prompt-injection eval pass rate on IG video/caption cases | N/A | `100%` | `npm run eval:llm` |

---

## 7. Open Questions (For Human Decision Before Coding)

- [ ] **Extraction Architecture:** Confirm **Option A (Recommended — Zero New Deps):** Global cache → Server public `/embed/captioned/` → On-device `react-native-webview` + `expo-file-system` (Maglev-style, user's IP) → manual fallback. *(Alternative B: native Android `yt-dlp` module like Maglev — +50 MB APK, Android-only, custom native dep. Alternative C: paid third-party Instagram downloader API like RapidAPI/Apify — recurring per-request cost & vendor lock-in.)*
- [ ] **Auto-routing UX:** When an Instagram link is shared to Ripe, confirm **immediate auto-watch + auto-classify** (*"Watching Reel…"* → jumps straight into Recipe or Workout review screen with 1-tap switch), rather than stopping on the *"What is this?"* chooser first.
- [ ] **Free vs. Pro gating:** Confirm global cache hits are **free for everyone** (`0` AI cost), while uncached Instagram video watching follows existing Pro/quota gating (`EVERYONE_PRO=false` in prod, `true` in dev).
- [ ] **Size/duration caps:** Confirm `<= 18 MB` / `<= 90 s` for Reels and `<= 6` images for carousels.
- [ ] **iOS Share Extension timing:** Keep iOS Share Extension as a separate follow-up PR (`feat/ios-share-extension`) or bundle in this branch? *(Recommended: separate PR after Android Reel Watcher is verified over ADB.)*

---

## 8. Human Validation (Mandatory Before Implementation)

> **Hard gate:** Do **not** write application code until a human signs off below.

- **Reviewer:** `<name>`
- **Decision:** `[ ] Approved` · `[ ] Approved with changes` · `[ ] Needs revision`
- **Date:** `YYYY-MM-DD`
- **Notes / Constraints Confirmed:** `<comments>`
