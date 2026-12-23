# Requirements Spec — Beginner Gym Exercise & Machine Guide

> **Status:** `Implemented (Phase B — 123/123 station guides; YouTube IDs pending upload)`
> **Issue(s):** `TBD` (log in `docs/issues/TRACKER.md` before implementation)
> **Owner:** Product & Engineering · **Created:** `2026-12-23` · **Last Updated:** `2026-12-23`
> **Related Docs:** [HLD](./hld.md) · [LLD](./lld.md) · [Parked 3D/Anatomy Roadmap](../exercise-3d-roadmap/backlog.md)

---

## 1. Problem & Goal

- **Problem statement:** Beginners walking into a gym often don't know **which machine or station to look for**, what an exercise is called on gym labels, how to set it up in 10 seconds, or where they should feel it. Today Ripe's [ExerciseDemoSheet.tsx](../../../components/workout/session/ExerciseDemoSheet.tsx) shows 3 text cues, `"You should feel it in"`, and two `free-exercise-db` photos (only 103 of 123 library exercises have photos, 20 are blank, and the photos don't show how to identify or set up the machine).
- **Target user / segment:** First-time and beginner gym-goers (Android & iOS, free and Pro users, sometimes on weak gym Wi-Fi/cellular) who want a short, calm, **watermark-free** visual guide — not a 5-minute tutorial.
- **Proposed outcome:** Replace `free-exercise-db` photos entirely with **Ripe's own offline-rendered, watermark-free short videos hosted on YouTube**, paired inside the existing `ExerciseDemoSheet` (already wired in both [LiveWorkout.tsx](../../../components/workout/live/LiveWorkout.tsx) and [preview.tsx](../../../app/app/(workout)/preview.tsx)) with:
  1. **Own rendered short video (hosted on YouTube):** ~10–20 s clean, watermark-free rendered clip per exercise showing *which machine/station it is*, *key setup point*, and *2–3 crisp reps*. Zero APK bloat, zero storage/bandwidth bill.
  2. **"What to look for" machine & station card:** Plain-English gym label, 1-line spotter description, and 1-line quick setup check — works 100% offline.
  3. **3 short form cues + "You should feel it in" + mini muscle-highlight graphic (v1):** Text cues plus a compact, static, watermark-free front/back muscle silhouette pre-rendered offline from CC BY 4.0 `human-muscle-rig`.
  4. **One-tap "Easier / Harder" swaps:** Preserve existing injury-safe progression buttons when a machine is taken or feels too hard.
- **Out of scope (v1 — see [exercise-3d-roadmap/backlog.md](../exercise-3d-roadmap/backlog.md)):**
  - Watermarked preview media (`previews.movekit.com`) anywhere in production.
  - Keeping `free-exercise-db` photos once Ripe's own renders cover the catalog.
  - Bundling video files inside the APK/IPA (zero binary bloat).
  - Paid MoveKit commercial video licensing.
  - Runtime 3D WebGL / Three.js / `expo-gl` interactive anatomy viewers.
  - Flexodeal finite-element biomechanics simulations.
  - Expanding `EXERCISE_LIBRARY` from 123 → 700+ exercises or full 13-language localization.
  - Tap-to-pick injury diagram or weekly muscle fatigue heatmaps.

### Existing Ripe Foundation (Reuse, Do Not Rebuild)
- [shared/planning/exerciseLibrary.ts](../../../shared/planning/exerciseLibrary.ts) — 123 exercises with `id`, `name`, `pattern`, `primary`, `secondary`, `equipment`, `cue`, `repStyle`, `jointStressTags`, `contraindications`.
- [lib/workout/exerciseDemos.ts](../../../lib/workout/exerciseDemos.ts) — currently maps 103 IDs to `free-exercise-db` + a YouTube search fallback URL.
- [lib/workout/exerciseGuide.ts](../../../lib/workout/exerciseGuide.ts) — deterministic `exerciseCues()`, `feelItIn()`, and `progression()` easier/harder ladders.
- [components/workout/session/ExerciseDemoSheet.tsx](../../../components/workout/session/ExerciseDemoSheet.tsx) — **already wired in both** [LiveWorkout.tsx](../../../components/workout/live/LiveWorkout.tsx) and [preview.tsx](../../../app/app/(workout)/preview.tsx) (via [PreviewRow.tsx](../../../components/workout/preview/PreviewRow.tsx)).

---

## 2. Functional Requirements

| ID | Priority | Requirement | Affected Layer |
| --- | --- | --- | --- |
| FR-1 | Must | **Replace `free-exercise-db` with Ripe's own watermark-free short rendered videos hosted on YouTube:** Remove dependency on `raw.githubusercontent.com/yuhonas/free-exercise-db` per exercise as each Ripe-owned render (created offline, e.g., using CC BY 4.0 `human-muscle-rig`) is uploaded to Ripe's YouTube channel (`youtubeVideoId`). Never reference `previews.movekit.com` or any watermarked source. | `lib`, `components` |
| FR-2 | Must | **Zero-bloat YouTube playback:** Do **not** bundle video files in the APK/IPA. Play Ripe's short YouTube video via the chosen playback mode (`react-native-webview` inline YouTube embed with `playsinline=1` & `rel=0` & `youtube-nocookie.com`, **or** zero-dep poster thumbnail that opens the YouTube video URL). See Open Decision #1. | `lib`, `components` |
| FR-3 | Must | **"What to look for" gym/machine spotter:** Every exercise in `EXERCISE_LIBRARY` (Phase A: all `machine` + `cable`; Phase B: all 123) displays: (a) common gym label/alias (e.g., *"Pec Deck / Chest Fly"*), (b) 1-line spotter description, and (c) 1-line quick setup check (seat/pin/bench/grip). | `lib`, `components` |
| FR-4 | Must | **Simple 3-cue guide:** Keep cues scannable (max 3 numbered steps: setup, key move, finish/breathing). Zero paragraphs or long tutorial copy. | `lib`, `components` |
| FR-5 | Must | **"You should feel it in" + mini muscle-highlight graphic (included in v1):** Show existing plain-English `feelItIn()` text **alongside** a compact, static, watermark-free front/back mini muscle silhouette pre-rendered offline from CC BY 4.0 `human-muscle-rig` (bundled tiny WebP/PNG/SVG or static URL; gracefully falls back to text-only if absent). | `lib`, `components` |
| FR-6 | Must | **Offline-first gym behavior:** All text (`machine spotter`, `setup check`, `3 cues`, `feel it in`) and mini muscle silhouettes (if bundled) work instantly with **zero network**. When offline/YouTube unreachable, hide/replace the video player with a calm offline message (and thumbnail if cached) — never show a broken WebView error page or spinner trap. | `lib`, `components` |
| FR-7 | Must | **Both entry points supported:** Verify `ExerciseDemoSheet` renders identically whether opened from [LiveWorkout.tsx](../../../components/workout/live/LiveWorkout.tsx) or [preview.tsx](../../../app/app/(workout)/preview.tsx) (`PreviewRow.tsx`, already wired with `onOpen` + `onSwap`). | `components`, `app` |
| FR-8 | Must | **Swap / machine-taken fallback:** Preserve existing injury-safe `"Easier version"` / `"Harder version"` progression buttons when `onSwap` is supplied. | `lib`, `components` |
| FR-9 | Must | **Fallback during render rollout:** Until all 123 YouTube videos are uploaded, exercises without a `youtubeVideoId` yet fall back to the YouTube search URL (`videoUrl`) and still show the full `"What to look for"` card + 3 cues + mini muscle map. No blank/broken player. | `lib`, `components` |
| FR-10 | Should | **Brand/channel hygiene & attribution:** Upload renders as **non-monetized** on Ripe's official YouTube channel (reduces ad likelihood, though YouTube ToS allows ads even on unmonetized videos) with **embedding enabled**, clear titles, and credit **Robin Neubauer / BodyParts3D (CC BY 4.0)** (and MoveKit if any aliases are imported) in both the YouTube video descriptions and `docs/legal/README.md`. | `docs`, YouTube |

### User Flows & Edge Cases
- **Happy path (mid-workout or preview):** User taps exercise in `preview.tsx` or `LiveWorkout.tsx` → `ExerciseDemoSheet` opens in `< 100 ms` → local `"What to look for"` card, 3 cues, and mini muscle highlight appear immediately → Ripe's own short YouTube video plays/launches with zero watermarks.
- **No Wi-Fi / basement gym:** YouTube cannot stream offline, so the player shows a quiet `"Video needs internet — follow the quick setup below"` placeholder; text cues, machine spotter, quick setup, and bundled mini muscle graphic all still work immediately.
- **Unknown / custom user-added exercise:** Hides machine spotter, cues, and muscle map cleanly; falls back to `"Search a video"` YouTube search link.
- **YouTube embed blocked/unavailable (region/network/adblock):** Graceful fallback button `"Open on YouTube"`.
- **Reduced motion:** Never autoplay video when OS reduced-motion is enabled.
- **Accessibility / dynamic font:** Scrollable sheet at `1.3x` font scale; badges use `maxFontSizeMultiplier={1.2}`; explicit `accessibilityLabel` on play/open/swap buttons.
- **Entitlement:** **Free for all users** (dev and prod alike).

---

## 3. Non-Functional Requirements (NFRs)

Reference baseline targets in [`docs/architecture/HLD.md`](../../architecture/HLD.md).

| Category | Target / Constraint | Notes |
| --- | --- | --- |
| **Scale** | 100k MAU — **0 Ripe API RPS added** | Video bytes served by YouTube; all text metadata is local. |
| **Hosting Cost** | **$0** (YouTube hosting) | Note: Cloudflare R2 free tier (10 GB storage, $0 egress, 10M reads/mo) is also documented in HLD ADR-001 as an ad-free alternative if YouTube ads/offline ever hurt UX. |
| **APK / Bundle Size** | **Zero bundled videos.** Mini muscle silhouette set kept tiny (`< 500 KB` total compressed WebP/SVG) | Keeps app download lean. |
| **Latency** | Sheet open → readable guide `< 100 ms`; video starts on user tap (or fast inline load) | Zero blocking request before sheet content appears. |
| **AI Cost Budget** | **$0 / 0 Gemini tokens** | Purely deterministic static data. |
| **Dependencies** | Zero new deps if link-out poster mode; **1 approved dep (`react-native-webview`)** if inline YouTube embed | Requires explicit approval per `AGENTS.md` before installing. |
| **Observability** | Consent-gated PostHog events: `exercise_guide_opened`, `exercise_guide_video_played` | Properties: `exerciseId`, `videoSource` (`ripe_youtube` / `search`), `hasMachineSpot`, `hasMuscleMap`, `openedFrom`. |

---

## 4. Business Constraints

- **Monetization / tier gating:** **Free** for all users (`EVERYONE_PRO=true` dev and `EVERYONE_PRO=false` prod behave identically).
- **YouTube Terms of Service compliance:**
  - Never paywall Ripe's embedded YouTube videos or sell access to YouTube playback directly.
  - Never hide/obscure YouTube branding, logo, or controls inside an iframe embed.
  - Keep videos **non-monetized** on Ripe's channel; still accept that YouTube may inject ads and shows same-channel related videos at the end (`rel=0` no longer removes the end screen).
  - Do **not** download/cache YouTube streams for offline playback (violates YouTube ToS).
  - Use privacy-enhanced domain `https://www.youtube-nocookie.com/embed/<id>` if embedding inline.
- **Licensing / watermark policy:** **Zero watermarks in production.** Strictly no `previews.movekit.com` URLs. All renders must be Ripe-owned (built from CC BY 4.0 `human-muscle-rig` with credit to Robin Neubauer & BodyParts3D/DBCLS, or original Blender/3D scenes).
- **Platform parity:** Android & iOS parity; local-only Android verification via ADB screenshot inspection.

---

## 5. Security & Safety Requirements

- [x] **No auth/IDOR or backend surface:** Read-only static data; zero new server endpoints or DB tables.
- [x] **No AI / prompt-injection surface:** Zero Gemini calls.
- [x] **URL & WebView safety (if using inline embed):**
  - Strictly allowlist only `https://www.youtube-nocookie.com/embed/<11-char-id>` (`^[A-Za-z0-9_-]{11}$`), never arbitrary URLs.
  - Disable file access and restrict WebView navigation (`originWhitelist` locked to YouTube embed domains; external taps open system browser/YouTube app).
- [x] **Watermark / license guardrail:** Unit test asserts zero `previews.movekit.com`, zero `watermark`, and zero leftover `raw.githubusercontent.com/yuhonas/free-exercise-db` URLs once migration completes.
- [x] **Injury safety:** Preserve existing `isExerciseSafeForInjuries()` filtering on progression swaps.
- [x] **No new secrets, env vars, or device permissions.**

---

## 6. Measurable Success Criteria

| Metric | Baseline | Target | Measurement Source |
| --- | --- | --- | --- |
| Library exercises with Ripe-owned watermark-free YouTube video | 0 / 123 (0%) | **Phase A: all `machine` + `cable`; Phase B: 123 / 123** | Unit test on `DEMO_VIDEOS` |
| Leftover `free-exercise-db` or watermarked URLs | 103 `free-exercise-db` | **0** (Phase B completion) | Unit test |
| Library exercises with `"What to look for"` machine/setup guide | 0 / 123 (0%) | **Phase A: all `machine` + `cable`; Phase B: 123 / 123** | Unit test on `MACHINE_SPOT_GUIDES` |
| Library exercises with mini muscle-highlight graphic | 0 / 123 (0%) | **123 / 123 (mapped via 10 `Muscle` groups)** | Unit test |
| Offline crash / broken WebView errors | 0 | **0** | Sentry + manual airplane-mode check |

---

## 7. Confirmed Decisions & Remaining Open Question

- **Confirmed (2026-12-23):**
  1. Replace `free-exercise-db` photos entirely with Ripe's own watermark-free short rendered videos (showing which machine to use, quick setup, and how to do the move).
  2. Include the compact static **mini muscle-highlight graphic** in **v1**.
  3. Host the rendered videos on **YouTube** (zero APK bloat, $0 hosting).
  4. Support opening `ExerciseDemoSheet` from workout preview too *(verified: [preview.tsx](../../../app/app/(workout)/preview.tsx) already wires `PreviewRow` → `ExerciseDemoSheet`!).*
- **One quick choice left before coding LLD:**
  - [ ] **YouTube playback mode:**
    - **Option 1 (zero new deps — recommended to start):** Show a clean Ripe-rendered static thumbnail poster + play icon inside `ExerciseDemoSheet` that opens the exact YouTube video URL (`Linking.openURL`) directly in the YouTube app. Zero ads/iframe quirks inside Ripe, instant load, zero `react-native-webview` native dep, tiny APK.
    - **Option 2 (inline embed):** Add `react-native-webview` and embed `youtube-nocookie.com/embed/<id>` directly inside the sheet (keeps users inside Ripe, but adds a native dependency, WebView memory overhead, possible YouTube pre-roll ads, and related-video end screens).

---

## 8. Human Validation (Mandatory Before Coding)

> **Hard gate:** Do **not** install new dependencies or write application code until the playback mode choice above is signed off below.

- **Reviewer:** Product owner · **Decision:** `[x] Approved (Option 2: inline WebView)` · **Date:** `2026-12-23`
- **Notes / Constraints Confirmed:** Phase A implemented (all 29 machine/cable + 16 key free-weight/bodyweight guides, `MuscleHighlight` SVG component, facade-mounted `youtube-nocookie.com` `WebView`, `free-exercise-db` removed). Add 11-char YouTube IDs to `YOUTUBE_VIDEO_IDS` in `lib/workout/exerciseDemos.ts` as Ripe renders are uploaded.
