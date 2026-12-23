# High-Level Design (HLD) — Beginner Gym Exercise & Machine Guide

> **Status:** `Implemented (Phase B — 123/123 station guides; YouTube IDs pending upload)`
> **Requirements Spec:** [requirements.md](./requirements.md)
> **Issue(s):** `TBD`
> **Owner:** Product & Engineering · **Created:** `2026-12-23` · **Last Updated:** `2026-12-23`

---

## 1. Context & Scope

- **Summary:** Replace `free-exercise-db` photos with **Ripe's own watermark-free short rendered videos hosted on YouTube**, paired with **local deterministic `"What to look for"` machine/setup guides**, **3 short cues**, and a **bundled compact static mini muscle-highlight graphic** (pre-rendered offline from CC BY 4.0 `human-muscle-rig`). Zero backend/DB/AI changes; zero APK video bloat.
- **Satisfies:** `FR-1` through `FR-10`.
- **Non-goals:** No server routes, no bundled MP4s, no watermarked `previews.movekit.com`, no runtime 3D rendering (`three`/`expo-gl`), no Flexodeal in app/server.

---

## 2. System Architecture & Component Boundaries

```mermaid
flowchart LR
    subgraph Offline["Offline Content Pipeline (Dev Workstation)"]
        HMR["human-muscle-rig (CC BY 4.0)<br/>+ Blender / Three.js"]
        HMR -->|"Render 10–20 s clean<br/>machine + form video"| YT["Ripe YouTube Channel<br/>(Non-monetized, embed ON,<br/>zero watermarks)"]
        HMR -->|"Export tiny static<br/>front/back muscle layers"| Assets["assets/muscles/<br/>(Bundled &lt; 500 KB total)"]
        MK["MoveKit JSON (CC BY 4.0)<br/>Optional gym labels/aliases only"] -.->|"Curated copy"| Machine["lib/workout/exerciseMachineGuide.ts"]
    end

    subgraph App["Ripe Mobile App"]
        Shared["shared/planning/exerciseLibrary.ts<br/>(canonical IDs, muscles, cues)"] --> Machine
        Shared --> Guide["lib/workout/exerciseGuide.ts"]
        YT --> Demos["lib/workout/exerciseDemos.ts<br/>(youtubeVideoId + poster)"]
        Assets --> MuscleMap["components/workout/session/MuscleHighlight.tsx"]
        Machine --> Sheet["components/workout/session/ExerciseDemoSheet.tsx"]
        Guide --> Sheet
        Demos --> Sheet
        MuscleMap --> Sheet
        Preview["app/app/(workout)/preview.tsx<br/>(already wired)"] --> Sheet
        Live["components/workout/live/LiveWorkout.tsx<br/>(already wired)"] --> Sheet
    end
```

| Component / Folder | Responsibility | Allowed Dependencies | Forbidden Dependencies |
| --- | --- | --- | --- |
| `shared/planning/` | Canonical `EXERCISE_LIBRARY` (`id`, `equipment`, `primary`, `secondary`, `cue`, `contraindications`) | Pure TS | React, RN, Expo, Node |
| `lib/workout/exerciseMachineGuide.ts` *(new)* | Gym label, 1-line spotter description, 1-line quick setup check | `shared/planning/exerciseLibrary.ts` | JSX, MMKV, `fetch`, `server/` |
| `lib/workout/exerciseDemos.ts` *(update)* | Maps exercise IDs → `youtubeVideoId` (Ripe's own render), optional poster thumbnail, and YouTube search fallback; zero `free-exercise-db` / zero watermarked hosts | Pure TS constants | Network calls, watermarked URLs |
| `lib/workout/muscleHighlight.ts` *(new)* | Resolves `primary` + `secondary` `Muscle[]` into front/back highlight layer keys | `shared/planning/exerciseLibrary.ts` | JSX |
| `components/workout/session/MuscleHighlight.tsx` *(new)* | Compact static front/back silhouette overlaying active `train` tint for primary/secondary muscles | `lib/ui/` tokens, `useColorFamily`, `expo-image` / `react-native-svg` | Hard-coded colors, 3D WebGL, gradients |
| `components/workout/session/ExerciseDemoSheet.tsx` *(update)* | Renders YouTube video card/player, `"What to look for"` card, 3 cues, `"You should feel it in"` + `MuscleHighlight`, easier/harder buttons | `components/ui/`, `lib/ui/` tokens, `lib/workout/` | Business logic, hard-coded colors, `expo-video` |

---

## 3. Data Flow

1. User taps an exercise in **either** `app/app/(workout)/preview.tsx` (`PreviewRow`) or `components/workout/live/LiveWorkout.tsx` (both already render `ExerciseDemoSheet`!).
2. `ExerciseDemoSheet` resolves **synchronously** from local modules:
   - `getExerciseDemo(id, name)` → `{ youtubeVideoId?, youtubeUrl, posterUrl?, fallbackSearchUrl }`
   - `getMachineSpotGuide(idOrName)` → `{ commonLabel, howToSpot, quickSetup }`
   - `exerciseCues(idOrName)` → 3 short bullets
   - `feelItIn(idOrName)` + `getMuscleHighlight(idOrName)` → plain-English muscle sentence + front/back layer keys
   - `progression(...)` → injury-safe easier/harder swap choices
3. **Video playback:**
   - **Option 1 (zero new deps):** Clean Ripe-rendered poster (`youtube.com/vi/<id>/hqdefault.jpg` disk-cached or tiny local WebP) with Play pill → tapping opens `https://www.youtube.com/watch?v=<id>` directly in YouTube app/browser.
   - **Option 2 (inline embed):** Lazy-loaded `react-native-webview` iframe using `https://www.youtube-nocookie.com/embed/<id>?playsinline=1&rel=0&modestbranding=1` with strict origin allowlist and `"Open on YouTube"` escape button.
4. **Offline / error path:** Text guide (`commonLabel`, `howToSpot`, `quickSetup`, 3 cues, `feelItIn`) and bundled mini `MuscleHighlight` render immediately with zero network. If YouTube is unreachable, show a calm `"Connect to watch the clip"` state instead of a raw error page.

---

## 4. Scalability & Bottlenecks (Target: 100k MAU)

- **API & DB load:** **Zero.** No new HTTP routes, Postgres tables, Valkey keys, or MMKV writes.
- **Video bandwidth & hosting cost:** **$0** via YouTube (also doubles as an organic discovery/marketing channel).
- **APK/IPA size:** Zero bundled MP4s. Static mini muscle-highlight layers (single base front/back silhouette + 10 tiny masked muscle overlays, or SVG paths generated once from `human-muscle-rig`) stay well under **500 KB** total (typically **~30–80 KB** as simplified SVG paths!).
- **YouTube embed/UX bottlenecks (honest risks & mitigations):**
  - *Ads & related videos:* Even with `rel=0` and monetization disabled, YouTube can still show ads and same-channel end-screen tiles. Mitigation: Option 1 opens YouTube cleanly outside the workout sheet, **or** keep R2 documented in ADR-001 as a zero-code-churn swap later.
  - *Offline gyms:* YouTube forbids downloading/caching streams offline. Mitigation: local machine spotter + quick setup + 3 cues + mini muscle silhouette carry the whole workout offline.
  - *Android WebView memory (Option 2 only):* Mount the WebView only after the user taps **Play** (facade pattern), never on sheet open, and unmount on sheet close.

---

## 5. Dev vs. Prod Pipeline & Rollout Plan

- **Dev & E2E (`RIPE_E2E=1`):** Same local code path. E2E flows must not depend on live YouTube streaming (assert local card/cues/muscle map render cleanly).
- **Prod:** Coolify/Hetzner API untouched.
  - If **Option 1 (poster → YouTube link):** ships via JS/OTA update (zero native changes).
  - If **Option 2 (`react-native-webview`):** requires a new native Android/iOS build (cannot ship via OTA alone).
- **Rollout phases:**
  - **Phase A:** Replace all `machine` + `cable` exercises with Ripe YouTube renders + `"What to look for"` machine guides + bundled mini `MuscleHighlight` (v1).
  - **Phase B:** Finish remaining `barbell`, `dumbbell`, `kettlebell`, `band`, and `bodyweight` exercises; remove the last `free-exercise-db` references completely.

---

## 6. Trade-Offs Considered: YouTube vs. Cloudflare R2 vs. Bundled

| Option | Storage / Bandwidth Cost | APK Size | Ads / Related Videos | Offline Gym Use | Native Deps | Verdict |
| --- | --- | --- | --- | --- | --- | --- |
| **YouTube (Option 1: poster → app)** | **$0** | **+0 MB** (only tiny poster/SVG) | Inside YouTube app (no ads/clutter inside Ripe UI) | No video offline (text + muscle map still work) | **0** | **Chosen (recommended mode)** |
| **YouTube (Option 2: inline WebView)** | **$0** | **+0 MB** (small WebView runtime overhead) | Possible ads & end-screen related grid; ToS keeps YouTube logo | No video offline | `react-native-webview` | Alternative if inline playback required |
| **Cloudflare R2 MP4s (`expo-video`)** | **$0 up to 10 GB storage, $0 egress, 10M Class B reads/mo** *(~$0.0185/GB-mo beyond 10 GB)* | **+0 MB** | **Zero ads, zero related videos, seamless loop** | Can disk-cache viewed clips | `expo-video` | Clean future upgrade (123 × ~1.5 MB = **~185 MB**, fits 50× inside R2's free 10 GB) |
| **Bundled MP4s in APK** | $0 | **+150–250 MB** | Zero ads | Works offline | `expo-video` | **Rejected** (APK bloat) |
| **MoveKit `previews.movekit.com`** | $0 | +0 MB | **Watermarked — illegal in prod** | No | — | **Rejected** |

---

## 7. Architecture Decision Records (ADRs)

### ADR-001: YouTube-Hosted Ripe Renders for v1 (With Clean Interface for Future R2 Swap)
- **Context:** Product prefers $0 YouTube hosting over APK bloat and wants zero third-party `free-exercise-db` photos or watermarks. At the same time, note that Cloudflare R2's free tier (10 GB storage, $0 egress, 10M reads/mo) could host ~185 MB of short clean MP4 loops for $0 if YouTube ads/end screens/offline limitations ever hurt UX.
- **Decision:** Host Ripe's own offline-rendered short videos on **YouTube** for v1 (non-monetized, embedding enabled, zero watermarks). Keep the resolver in `lib/workout/exerciseDemos.ts` returning an abstract demo descriptor so swapping to R2 self-hosted MP4s later only touches `exerciseDemos.ts` and the media component.
- **Consequences:** $0 hosting, zero APK bloat, bonus YouTube channel discovery; accepts no offline video caching (mitigated by offline-first text guide + bundled mini muscle map).

### ADR-002: Pre-Rendered SVG/Static Mini Muscle Highlight in v1
- **Context:** Users want the mini muscle-highlight graphic in v1 without runtime 3D GPU cost or native deps.
- **Decision:** Export clean front/back silhouette + 10 muscle-group mask paths **once** from CC BY 4.0 `human-muscle-rig` (credited to Robin Neubauer & BodyParts3D/DBCLS) as tiny React Native SVG paths (or `< 500 KB` WebPs) styled exclusively with Ripe's `useColorFamily("train")` semantic tokens.
- **Consequences:** Instant offline render, works identically in light & dark mode, zero runtime 3D or network overhead.

### ADR-003: Keep Machine Spotter Data Outside `shared/planning/exerciseLibrary.ts`
- **Context:** `shared/planning/exerciseLibrary.ts` is already 427 lines and loaded by the API server too; UI spotting copy isn't needed on the server.
- **Decision:** Place machine identification strings in `lib/workout/exerciseMachineGuide.ts` keyed by canonical `LibraryExercise["id"]`.

---

## 8. Security & Verification Strategy

- **Allowlist enforcement:** Unit test ensures every `youtubeVideoId` matches `/^[A-Za-z0-9_-]{11}$/`, zero `previews.movekit.com` or watermarked URLs exist, and (once Phase B finishes) zero `free-exercise-db` URLs remain.
- **Verification:** `npm run typecheck && npm run lint && npm test` + local Android ADB screenshot verification (light, dark, airplane/offline mode, `1.3x` font scale, opened from both `preview.tsx` and `LiveWorkout.tsx`).

---

## 9. Human Review Sign-Off

- **Reviewer:** Product owner · **Date:** `2026-12-23` · **Decision:** `[x] Approved (Option 2: inline WebView)`
