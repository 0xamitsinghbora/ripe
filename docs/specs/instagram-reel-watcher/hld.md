# High-Level Design (HLD) — Instagram Reel & Post Watcher

> **Status:** `Implemented`
> **Requirements Spec:** [requirements.md](./requirements.md)
> **Issue(s):** `TBD`
> **Owner:** `TBD` · **Created:** `2026-12-24` · **Last Updated:** `2026-12-24`

---

## 1. Context & Scope

- **Summary:** Adds zero-friction Instagram Reel/Post watching on top of Ripe's existing share intake (`plugins/withAndroidShareTarget.js`, `shared/share/shareUrl.ts`, `app/app/(share)/intake.tsx`). Combines the best ideas of **Maglev** (on-device extraction on the user's residential/mobile IP, avoiding datacenter IP blocks) and **fastvideosave.net** (lightweight public `/embed/captioned/` resolution) with Ripe's global shortcode cache and Gemini multimodal watching — using **zero new npm dependencies**.
- **Non-goals:** Bundling `yt-dlp`/Python binaries, bypassing logins/CAPTCHAs/anti-bot walls, or persisting third-party Instagram videos on R2/disk.

---

## 2. System Architecture & Component Boundaries

```mermaid
flowchart LR
    IG["Instagram Share Sheet"] --> Intent["Android ACTION_SEND<br/>withAndroidShareTarget"]
    Intent --> Intake["ShareIntakeScreen<br/>app/app/(share)/intake.tsx"]
    Intake --> Hook["useInstagramWatcher<br/>lib/share/"]
    Hook -->|"1. Cache check"| Lookup["POST /v1/share/instagram/lookup"]
    Lookup --> Cache[("Valkey / Postgres<br/>instagram:shortcode")]
    Hook -->|"2. Miss: try server embed<br/>(or fallback to device)"| WebView["Offscreen Incognito WebView<br/>react-native-webview (user IP)"]
    WebView -->|"Public .mp4 / .jpg + caption"| Download["expo-file-system<br/>(capped ≤18MB / ≤90s)"]
    Download -->|"3. Ephemeral multipart upload"| Analyze["POST /v1/share/instagram/analyze<br/>(bulkhead: 3 concurrent)"]
    Analyze --> Gemini["Gemini Files API (video)<br/>or inlineData (images)<br/>Single call: classify + extract"]
    Gemini -->|"finally: delete file"| Cleanup["Temp + Files API Delete"]
    Analyze --> Cache
    Analyze --> Review["Recipe Import OR Workout Import<br/>+ Personal Deterministic Audit"]
```

| Component / Folder | Responsibility | Allowed Dependencies | Forbidden Dependencies |
| --- | --- | --- | --- |
| `shared/share/` | Pure Instagram URL/shortcode helpers & embed-payload normalizer | None (pure TS) | React, RN, Expo, Node built-ins |
| `shared/api.ts` | Contracts for `lookup`, `analyze`, `instagram_video`, `instagram_carousel` | Pure TS | React, RN, Node |
| `server/src/services/instagramWatch.ts` | Cache lookup, public embed SSRF-safe fetch, magic-byte validation, Gemini classify+extract, immediate cleanup | `shared/`, `net/publicFetch.ts`, `ai/gemini.ts`, `services/cache.ts` | `app/`, `components/`, `lib/` |
| `server/src/ai/gemini.ts` | Add optional `uploadAndWatchVideo` / `jsonWithVideoFile` wrapper using `@google/genai` `ai.files.upload` + poll + `ai.files.delete` in `finally` | `@google/genai` | Permanent storage |
| `server/src/routes/shareRoutes.ts` | `/v1/share/instagram/lookup` & `/v1/share/instagram/analyze` with auth, quotas, upload bulkhead, `bodyLimit` | `services/`, `requestSchemas.ts` | Direct DB bypass |
| `lib/share/instagramEmbedParser.ts` | Pure parser + JS snippet injected into incognito WebView to extract public `<video>`, carousel `<img>`, and caption (no cookies, aborts on login/challenge) | `shared/` | JSX |
| `lib/share/useInstagramWatcher.ts` | State machine: `lookup` → `device_extract` → `download` → `upload_analyze` → `done | needs_input | error` | `lib/api/client.ts`, `expo-file-system`, `shared/` | Raw `fetch` to API, JSX |
| `components/share/InstagramEmbedExtractor.tsx` | Minimal hidden/0×0 hardened `WebView` host driven by `useInstagramWatcher` | `react-native-webview`, `lib/share/` | Business logic, persistent cookies |
| `app/app/(share)/intake.tsx` | Thin screen: auto-starts watcher for Instagram URLs, routes directly to Recipe/Workout import, calm fallback on `needs_input` | `components/share/`, `lib/share/` | Direct API/MMKV calls |

---

## 3. Data Flow

### Online — Cache Hit (Fast Path, ~40%+ at scale)
1. User taps Instagram **Share → Ripe** (`ACTION_SEND` `text/plain` containing `https://www.instagram.com/reel/<CODE>/?igsh=...`).
2. `withAndroidShareTarget` rewrites to `ripe://app/(share)/intake?text=...`.
3. `ShareIntakeScreen` parses canonical URL + shortcode (`shared/share/shareUrl.ts`).
4. `useInstagramWatcher` calls `POST /v1/share/instagram/lookup` (`{ url }`).
5. Cache hit returns `{ status: "hit", kind: "recipe" | "workout" | "neither", sourceBasis, recipe? | workout? }` — **0 bytes downloaded, 0 Gemini tokens, free for all users**.
6. App runs deterministic personal audit (`auditRecipeFit` / `auditWorkout`) locally or via existing helpers and `router.replace` straight into `(mealPlan)/import` or `(workout)/import`.

### Online — Cache Miss (Maglev-style On-Device Extraction)
1. Lookup returns `{ status: "miss", serverExtract?: ... }` (if the server's optional public `/embed/captioned/` check succeeded without blocking, it runs right away and skips step 2!).
2. On `miss`, `InstagramEmbedExtractor` loads `https://www.instagram.com/reel/<CODE>/embed/captioned/` (or `/p/<CODE>/embed/captioned/`) in an **incognito** `react-native-webview` using the **user's own mobile/residential IP**.
   - If the page redirects to `/accounts/login/`, shows a login wall, or presents a challenge/CAPTCHA → **abort immediately**, emit `needs_input` (`reason: "login_or_private"`). Never attempt to solve/bypass.
   - Otherwise extract caption text, direct video URL (`.mp4`), or carousel image URLs (`.jpg`/`.webp`).
3. Client validates media URL is `https://` on `*.cdninstagram.com` / `*.fbcdn.net`, checks `Content-Length` / duration (video `<= 18 MB`, `<= 90 s`; images `<= 6`, resized `<= 2 MB` each), and downloads to app cache directory via `expo-file-system`.
4. Client uploads multipart `FormData` to `POST /v1/share/instagram/analyze` via `lib/api/client.ts` (and immediately deletes the local temp file in `finally`).
5. Server validates magic bytes + limits under a dedicated `MAX_CONCURRENT_VIDEO_UPLOADS = 3` bulkhead, writes video stream to an ephemeral temp file (`os.tmpdir()`), uploads to Gemini Files API (`ai.files.upload`), polls until `ACTIVE` (max 60 s), invokes Gemini **once** to classify (`recipe | workout | neither`) and extract structured JSON (`mediaResolution: "low"`, `thinking: "minimal"`), **deletes** both the Gemini file and local temp file in `finally`.
6. Server caches **only** the tenant-neutral structured extraction JSON under `ig-watch:v1:<shortcode>` (30-day TTL in Valkey + Postgres `lookup_cache`) — plus populates existing `recipe-import` / `workout-import` cache keys if appropriate.
7. Client receives structured result, runs deterministic personal audit, and `router.replace` straight to `(mealPlan)/import` or `(workout)/import`.

### Offline / Blocked / Private Fallback
- Offline → saved to `shared_inbox_queue` (MMKV).
- Private / deleted / login wall / oversized / Instagram markup change → calm fallback screen offering **Paste caption** / **Pick screenshot** and quick toggle between *Save recipe* and *Check & save workout*.

---

## 4. Scalability & Bottlenecks (Target: 100k MAU)

- **Viral deduplication:** One viral Reel shared by 10,000 users triggers **1** extraction + **1** Gemini call. 9,999 users get a `< 150 ms` cache hit from Valkey/Postgres.
- **No datacenter IP bottleneck:** Moving fallback extraction onto the user's own phone IP eliminates the #1 failure mode of `fastvideosave.net`-style scrapers hosted on Hetzner/AWS.
- **Memory safety on Hetzner VPS:** Stream multipart video to a temp file (never `Buffer.concat` 18 MB × N on the Node heap!). Separate bulkhead (`MAX_CONCURRENT_VIDEO_UPLOADS = 3` per worker) prevents slow Reel uploads from starving meal-photo logging (`MAX_CONCURRENT_UPLOADS = 8`).
- **AI cost control:** Single combined classify+extract Gemini call (`mediaResolution: "low"`, `thinking: "minimal"`). Static system instruction prefix-cached. Global daily circuit breaker (`AI_DAILY_GLOBAL_LIMIT`) + per-user `TIER_QUOTAS` protect spend.
- **Storage:** Zero R2/S3 permanent storage cost. Ephemeral temp files only (`finally` cleanup + startup sweep of stale `/tmp/ripe-ig-*` files older than 10 min).

---

## 5. Dev vs. Prod Pipeline & Rollout Plan

- **Dev:** Local Postgres + Valkey + `EVERYONE_PRO=true`. Test with real public recipe/workout Reels on a physical/local Android device over ADB (and mocked HTTP fixtures in unit tests — never fake LLM evals!).
- **Prod:** Coolify on Hetzner VPS, `AUTH_REQUIRED=true`, `EVERYONE_PRO=false`, `AI_DAILY_GLOBAL_LIMIT` set. Zero new secrets required; optional `IG_EXTRACTOR_URL` / `IG_EXTRACTOR_TOKEN` left unset by default.
- **Rollout & safety valve:** Keep existing manual paste / chooser button always accessible on the watcher screen; add optional server env flag `IG_WATCH_ENABLED` (default `true`) so server-side video analysis can be toggled off instantly if Gemini cost or traffic spikes (cache hits keep working!).

---

## 6. Trade-Offs Considered

| Option | Pros | Cons | Decision |
| --- | --- | --- | --- |
| **A. Hybrid: Global cache + Server public embed + On-device incognito WebView (`react-native-webview`)** | Zero new npm deps; works on user's IP (no Hetzner IP blocks); iOS+Android compatible; zero proxy/API bills; ephemeral media | Embed HTML format can shift occasionally (isolated in 1 small parser file + fallback UI) | **Chosen (Recommended)** |
| **B. On-device native `yt-dlp` (like Maglev)** | Very high extractor coverage | +50 MB APK bloat, Python/FFmpeg native packaging, Android-only, hard to maintain in Expo | Rejected for v1 |
| **C. Server-side only (`fastvideosave.net` clone)** | Simpler client | Datacenter IPs get blocked quickly by Instagram; requires paid rotating proxies | Rejected as sole path |
| **D. Paid third-party IG downloader API (RapidAPI/Apify)** | Offloads markup maintenance | Per-call cost, external privacy/uptime dependency, vendor lock-in | Deferred as optional `IG_EXTRACTOR_URL` adapter |

---

## 7. Architecture Decision Records (ADRs)

### ADR-001: On-Device Public Embed Extraction + Global Shortcode Cache
- **Context:** Datacenter IPs (Hetzner VPS) are aggressively rate-limited/login-walled by Instagram, while bundling `yt-dlp` bloats the APK and breaks iOS.
- **Decision:** Always check a global tenant-neutral shortcode cache first; on miss, attempt a lightweight SSRF-safe public embed fetch and fall back to an incognito on-device `react-native-webview` extractor (already installed) using the user's own IP. Never bypass logins or CAPTCHAs.
- **Consequences:** High real-world success rate at `$0` infra cost and zero new dependencies. Small isolated parser (`lib/share/instagramEmbedParser.ts`) needs occasional maintenance if Instagram changes `/embed/captioned/` markup, gracefully falling back to caption paste on failure.

### ADR-002: Single-Call Multimodal Classify + Extract with Immediate Media Deletion
- **Context:** Users want *"tap Share to Ripe → done"* without first deciding recipe vs. workout or uploading the same Reel twice.
- **Decision:** One Gemini Files API (video) or `inlineData` (images) call classifies `recipe | workout | neither` and extracts the structured payload simultaneously, then deletes the media from Gemini Files API and temp disk in `finally`.
- **Consequences:** Cuts latency and token cost in half vs. two calls; zero copyright/storage liability for third-party videos.

---

## 8. Security & Verification Strategy

- **Threats covered:** SSRF (strict `publicFetch.ts` + Meta CDN allowlist), memory DoS (stream to temp file + bulkhead `3` + size/duration cap), prompt injection (`<untrusted_instagram_source>` delimiters + JSON schema + food/exercise catalog validation), WebView leakage (incognito, no cookies, host allowlist), login-wall/anti-bot bypass (strictly aborted).
- **Verification:** Unit tests (shortcode/embed parser, magic bytes, cleanup, cache separation, SSRF allowlist), integration tests (`server/test/instagramWatch.test.ts`), live Gemini eval (`evals/` with real public recipe/workout/injection cases), and local ADB screenshot + real Instagram share-intent test on Android.

---

## 9. Human Review Sign-Off

- **Reviewer:** `<name>` · **Date:** `YYYY-MM-DD` · **Decision:** `[ ] Approved` · `[ ] Revise`
