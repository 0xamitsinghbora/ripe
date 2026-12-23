# Low-Level Design (LLD) — Beginner Gym Exercise & Machine Guide

> **Status:** `Implemented (Phase B — 123/123 station guides; YouTube IDs pending upload)`
> **Requirements:** [requirements.md](./requirements.md) · **HLD:** [hld.md](./hld.md)
> **Issue(s):** `TBD`
> **Implementation Order:** `lib/` → `components/` → `tests/` & `docs/legal/` (zero `shared/` or `server/` breaking changes)

---

## 1. Exact File Plan

| Layer | Path | Action | Purpose |
| --- | --- | --- | --- |
| `lib/` | `lib/workout/exerciseMachineGuide.ts` | `NEW` | Pure TS map of `{ commonLabel, howToSpot, quickSetup, stationNote? }` keyed by `EXERCISE_LIBRARY` ID + `getMachineSpotGuide(idOrName)` |
| `lib/` | `lib/workout/exerciseMachineGuide.test.ts` | `NEW` | Coverage, concise length caps, unknown ID fallback |
| `lib/` | `lib/workout/exerciseDemos.ts` | `UPDATE` | Replace `free-exercise-db` `DEMO_IDS` with `YOUTUBE_VIDEO_IDS` (Ripe's own watermark-free renders); keep `fallbackSearchUrl` during rollout |
| `lib/` | `lib/workout/exerciseDemos.test.ts` | `NEW` | Validates 11-char YouTube IDs, **zero** `previews.movekit.com` / watermarked hosts, tracks Phase A/B `free-exercise-db` removal |
| `lib/` | `lib/workout/muscleHighlight.ts` | `NEW` | Pure mapper from `idOrName` → `{ primary: Muscle[]; secondary: Muscle[]; showFront: boolean; showBack: boolean }` |
| `lib/` | `lib/workout/muscleHighlight.test.ts` | `NEW` | Tests primary/secondary split, front/back visibility flags, unknown ID fallback |
| `components/` | `components/workout/session/MuscleHighlight.tsx` | `NEW` | Compact static front/back silhouette (`react-native-svg` paths derived offline from CC BY 4.0 `human-muscle-rig`, colored with `useColorFamily("train")`) |
| `components/` | `components/workout/session/ExerciseDemoSheet.tsx` | `UPDATE` | Render YouTube demo card (Option 1 poster → YouTube **or** Option 2 facade-mounted `react-native-webview` pending final choice), `"What to look for"` card, 3 cues, `"You should feel it in"` + `MuscleHighlight`, easier/harder buttons |
| `app/` | `app/app/(workout)/preview.tsx` | `VERIFY ONLY` | Already renders `<ExerciseDemoSheet>` on `PreviewRow` `onOpen` with `onSwap` wired |
| `components/` | `components/workout/live/LiveWorkout.tsx` | `VERIFY ONLY` | Already renders `<ExerciseDemoSheet>` |
| `docs/` | `docs/legal/README.md` | `UPDATE` | Credit Robin Neubauer & BodyParts3D / DBCLS (**CC BY 4.0**) for `human-muscle-rig` renders & muscle silhouettes (plus MoveKit CC BY 4.0 if any aliases are used) |

> **Dependency note:**
> - **Option 1 (poster → YouTube link):** **0 new npm packages.**
> - **Option 2 (inline embed):** Requires explicit approval to add `react-native-webview` + native rebuild (Android/iOS).

---

## 2. Types & Contracts (Pure Client `lib/`, Zero API Changes)

### `lib/workout/exerciseMachineGuide.ts`

```ts
export type MachineSpotGuide = {
  /** Common label printed on gym machines / racks, e.g. "Pec Deck / Chest Fly". */
  commonLabel: string;
  /** One short sentence helping a beginner spot the right station in the gym. */
  howToSpot: string;
  /** One fast setup check before the first rep (seat height, pin, bench angle, grip). */
  quickSetup: string;
  /** Optional plain-English note if no machine is required. */
  stationNote?: string;
};

export function getMachineSpotGuide(idOrName: string): MachineSpotGuide | undefined;
```

### `lib/workout/exerciseDemos.ts`

```ts
export type ExerciseDemo = {
  /** Ripe-owned, watermark-free YouTube video ID (11 chars) when rendered & uploaded. */
  youtubeVideoId?: string;
  /** Direct watch URL when youtubeVideoId exists; otherwise YouTube search fallback. */
  videoUrl: string;
  /** Privacy-enhanced embed URL (Option 2 only). */
  embedUrl?: string;
  /** Disk-cached thumbnail URL (YouTube hqdefault or Ripe-hosted static frame). */
  posterUrl?: string;
  /** True when showing Ripe's own render vs. generic YouTube search fallback. */
  isRipeVideo: boolean;
};

export const YOUTUBE_ID_RE = /^[A-Za-z0-9_-]{11}$/;
```

### `lib/workout/muscleHighlight.ts`

```ts
import type { Muscle } from "@/shared/planning/exerciseLibrary";

export type MuscleHighlightData = {
  primary: Muscle[];
  secondary: Muscle[];
  /** Hint so compact layout emphasizes the side(s) with active muscles. */
  showFront: boolean;
  showBack: boolean;
};

export function getMuscleHighlight(idOrName: string): MuscleHighlightData | undefined;
```

Front vs. back side mapping:
- **Front:** `chest`, `shoulders`, `quads`, `biceps`, `core`
- **Back:** `back`, `shoulders`, `hamstrings`, `glutes`, `triceps`, `calves`

---

## 3. Sample Content Tone (`exerciseMachineGuide.ts`)

| Exercise ID | `commonLabel` | `howToSpot` | `quickSetup` |
| --- | --- | --- | --- |
| `ex-leg-press` | `45° Leg Press` | `Seated sled with a wide angled footplate and weight pegs on the sides.` | `Feet hip-width in the middle of the plate; unlock safety handles before bending.` |
| `ex-pec-deck` | `Pec Deck / Chest Fly` | `Upright seat with two long padded arms or handles that swing together.` | `Set seat so handles sit level with the middle of your chest.` |
| `ex-lat-pulldown` | `Lat Pulldown` | `High cable station with a wide bar hanging overhead and a knee pad.` | `Lock the thigh pad snugly so your hips stay down as you pull.` |
| `ex-seated-cable-row` | `Seated Cable Row` | `Low pulley seat with two angled footplates and a narrow V-handle.` | `Sit tall with a slight knee bend and keep the handle at belly height.` |
| `ex-lying-leg-curl` | `Lying Leg Curl` | `Flat or slightly angled bench with a roller pad behind your ankles.` | `Line your knees up with the machine's pivot circle before curling.` |
| `ex-rdl` | `Barbell or Rack` | `Any free Olympic bar (20 kg standard) or preset rack barbell.` | `Set safety pins near mid-thigh so you don't have to lift from the floor.` |

*(Phase A: all `machine` and `cable` exercises in `EXERCISE_LIBRARY`. Phase B: remaining `barbell`, `dumbbell`, `kettlebell`, `band`, and `bodyweight` entries.)*

---

## 4. Offline Render Pipeline Spec (One-Off Workstation Script, Not in App Bundle)

To keep renders fast, consistent, and **100% watermark-free**:
1. Source model: `robin38n/human-muscle-rig` (CC BY 4.0 — credit **Robin Neubauer** and **BodyParts3D / DBCLS**).
2. Video format for YouTube upload:
   - **Length:** 10–20 seconds (3–4 s highlight of the machine/station & setup pin, then 2–3 smooth reps at natural tempo, looping visually).
   - **Aspect:** `16:9` (1080p) or `1:1` (avoid forced vertical cropping inside sheet); clean neutral light/graphite background matching Ripe's calm aesthetic; no baked watermarks or noisy intro/outro.
   - **Channel settings:** Non-monetized, Embedding **ON**, Public or Unlisted (Unlisted keeps clutter off the public channel if preferred; Public doubles as free organic discovery), CC BY 4.0 credit in description.
3. Mini muscle SVG asset export (done **once**):
   - Export simplified front + back silhouette outlines and 10 named muscle group `<path>` strings (matching `Muscle` in `shared/planning/exerciseLibrary.ts`).
   - Target total file size: `< 80 KB` in `components/workout/session/musclePaths.ts` (zero runtime network load, instant light/dark theme switching via semantic tokens!).

---

## 5. Database, Valkey & MMKV Changes

- **PostgreSQL / Drizzle:** None.
- **Valkey:** None.
- **MMKV:** None.

---

## 6. Auth, Permissions & Entitlements

- Free for all users (signed-out, signed-in, Free, Pro).
- Zero `userId` scoping or server endpoints.
- Identical under `EVERYONE_PRO=true` (dev) and `EVERYONE_PRO=false` (prod).

---

## 7. AI / Prompt Design

*Omitted — zero LLM / Gemini calls.*

---

## 8. Error Handling & Edge Cases

| Scenario | Expected Behavior | User-Facing Fallback |
| --- | --- | --- |
| Gym basement / offline | Text guide (`commonLabel`, `howToSpot`, `quickSetup`, 3 cues, `feelItIn`) + `MuscleHighlight` render immediately | Video area shows calm `"Video needs internet — follow the quick setup below"` (no broken WebView/error alert) |
| Exercise not yet rendered (no `youtubeVideoId`) | `isRipeVideo: false` | Full local card + `MuscleHighlight` + `"Search a video"` YouTube search button |
| Custom / unknown exercise | `getMachineSpotGuide`, `exerciseCues`, `getMuscleHighlight` return `undefined` / `[]` | Exercise title + `"Search a video"` button only (no hallucinated cues) |
| Invalid YouTube ID (defensive check) | Rejected by `YOUTUBE_ID_RE` | Falls back to search URL |
| Reduced motion enabled | Never auto-plays iframe video | Poster shown until user taps Play |
| WebView navigation attempt (Option 2 only) | `onShouldStartLoadWithRequest` allows only `youtube-nocookie.com` / `youtube.com` embed URLs | External links open system browser safely |

---

## 9. UI & Accessibility Notes (`docs/context/frontend.md`)

- **Design system:** Plus Jakarta Sans only; reuse `Surface`, `Text`, `Button`, `ModalSheet`, `PressableScale` from `components/ui/`; `useColorFamily("train")` for the video card tint and active muscle highlight (**primary** = deeper `accent`/family fill, **secondary** = softer `tint` fill, **inactive** = quiet muted surface token — zero hex/rgb literals!).
- **Forbidden (ESLint-enforced):** No hex literals, no `rgb()`/`rgba()`, no numeric `borderRadius`/`fontSize`, no `expo-linear-gradient`, no alternate icon packs (use `lucide-react-native` only), no `✦` sparkles.
- **Calm hierarchy inside `ExerciseDemoSheet`:**
  1. Video card (`height: 200`, `radius.lg`, watermark-free poster + Play pill; Option 2 mounts WebView only after tap)
  2. Exercise title (`variant="title2" weight="800"`, `accessibilityRole="header"`)
  3. **Compact `"What to look for"` `Surface` (`padding="md"`):** `commonLabel` → `howToSpot` → `Setup:` `quickSetup`
  4. 3 numbered cues (existing `accent` circles with `maxFontSizeMultiplier={1.2}`)
  5. **`"You should feel it in"` `Surface` (`padding="md"`):** text summary left + compact `MuscleHighlight` front/back SVG right
  6. Subtle `"Open on YouTube"` / `"Search a video"` text button (for full tutorials if wanted)
  7. Sticky bottom `"Easier version"` / `"Harder version"` buttons (when `onSwap` provided)
- **Maestro compatibility:** Verify `.maestro/audit/32-workout-active-modal.yaml`, `.maestro/audit/59-workout-preview.yaml`, `.maestro/audit/61-workout-session.yaml` stay green without depending on live YouTube network calls.

---

## 10. Acceptance Criteria & Test Matrix

- [ ] **AC-1 (FR-1, Security):** Zero `previews.movekit.com` or watermarked URLs; all mapped `youtubeVideoId` values pass `YOUTUBE_ID_RE`; Phase B removes every `free-exercise-db` URL. → `lib/workout/exerciseDemos.test.ts`
- [ ] **AC-2 (FR-3):** Every `machine` and `cable` exercise (Phase A; all 123 in Phase B) has concise non-empty `commonLabel`, `howToSpot`, and `quickSetup` (`<= 140` chars each). → `lib/workout/exerciseMachineGuide.test.ts`
- [ ] **AC-3 (FR-4, FR-5):** `getMuscleHighlight()` returns accurate primary/secondary muscles + front/back flags for all 123 exercises, `undefined` for unknown IDs. → `lib/workout/muscleHighlight.test.ts`
- [ ] **AC-4 (FR-6):** Airplane-mode / offline test shows full machine spotter + 3 cues + `MuscleHighlight` with zero crashes or broken error screens. → Local ADB emulator/device check
- [ ] **AC-5 (FR-7):** Verified in **both** `app/app/(workout)/preview.tsx` (`PreviewRow`) and `components/workout/live/LiveWorkout.tsx`. → Local ADB screenshot check (light, dark, `1.3x` font scale)
- [ ] **AC-6 (FR-10):** CC BY 4.0 credit added to `docs/legal/README.md` (and YouTube video descriptions).
- [ ] **Gate:** `npm run typecheck && npm run lint && npm test` pass with zero errors.

---

## 11. Human Review Sign-Off (Before Coding)

- **Reviewer:** Product owner · **Date:** `2026-12-23` · **Decision:** `[x] Approved (Option 2: inline WebView)`
