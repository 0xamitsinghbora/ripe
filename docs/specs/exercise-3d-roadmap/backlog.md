# Exercise 3D, Anatomy & Biomechanics — Parked Use-Case Backlog

> **Status:** `Backlog / Parked` (not scheduled for v1)
> **Active v1 Spec:** [`beginner-exercise-guide/`](../beginner-exercise-guide/requirements.md) — simple, watermark-free beginner gym & machine guide
> **Created:** `2026-12-23` · **Last Updated:** `2026-12-23`

This document captures every future use case evaluated across **MoveKit**, **Human Muscle Rig**, and **Flexodeal**, so nothing gets lost while v1 stays small, free, fast, and watermark-free.

---

## 1. Source Repositories & Constraints Matrix

| Repo | What It Provides | License & Cost | Runtime Fit for Ripe |
| --- | --- | --- | --- |
| [`movekit-dev/exercise-database`](https://github.com/movekit-dev/exercise-database) | 708 exercises (JSON/CSV), gym-slang aliases, muscles, movement patterns, 12–13 languages, native MCP server (`https://movekit.com/mcp/catalog`), 3D H.264 MP4 loops (~1.8 MB avg) | **Metadata/i18n/aliases:** CC BY 4.0 (commercial OK w/ attribution). **Preview videos (`previews.movekit.com`):** watermarked, **dev-only — NEVER ship to prod**. **Clean MP4s:** paid MoveKit commercial license (self-hostable on R2/S3). | Metadata = immediate fit (`shared/`/`lib/`). Clean MP4s = needs `expo-video` + R2 hosting + license purchase. MCP = dev-time only. |
| [`robin38n/human-muscle-rig`](https://github.com/robin38n/human-muscle-rig) | 261 anatomical structures & 76 joints (bones, muscles, tendons), adapted from BodyParts3D, exported as glTF/GLB & USDZ (Three.js / Blender friendly) | **CC BY 4.0** (attribution required to **Robin Neubauer** and **BodyParts3D / DBCLS**) | **Pre-rendered stills/SVGs/loops:** great fit (zero runtime GPU cost). **Interactive 3D in RN:** heavy (261 structures), needs new deps (`expo-gl`/`three` or `react-native-webview`) + mesh decimation + local Android perf test. |
| [`sfu-nml/flexodeal`](https://github.com/sfu-nml/flexodeal) | C++ / `deal.II` finite-element solver modeling active/passive 3D skeletal muscle contraction (Hill-type + hyperelastic tissue/tendons/fat) | **LGPL-2.1** | **Not for app or API runtime** (compute-heavy C++ violates `< 150 ms` API target & RN bundle). **Offline workstation render pipeline only.** |

---

## 2. Use-Case Catalog

### A. Form & Workout Video Generation
| ID | Use Case | Powered By | Where in Ripe | Effort / Cost | Notes |
| --- | --- | --- | --- | --- | --- |
| UC-01 | **Looping clean 3D form clips (ad-free, offline-cacheable)** replacing YouTube playback | MoveKit (licensed MP4s) or Ripe renders on Cloudflare R2 (`10 GB` free, `$0` egress) + `expo-video` | `ExerciseDemoSheet.tsx` | Medium / Paid (MoveKit) or $0 (own renders) | Clean upgrade path if YouTube ads/end screens/offline gyms become a friction point after v1. |
| UC-02 | **Auto-generated "Today's Workout" preview reels** (15 s stitched routine preview before Start) | MoveKit clean MP4s (or offline ffmpeg stitch) | `TodayCard.tsx` / workout preview | Medium / Paid license | Great first-impression polish for Push/Pull/Legs sequences. |
| UC-03 | **Custom Ripe-branded exercise loops** (for niche moves or injury mods MoveKit lacks) | Human Muscle Rig (posed in Blender/Three.js, rendered offline) | R2 static CDN → `ExerciseDemoSheet.tsx` | Medium / Free (CC BY 4.0) | 100% watermark-free, consistent visual aesthetic, zero ongoing API fee. |
| UC-04 | **Slow-mo "why this works" contraction clips** (eccentric stretch vs. concentric squeeze, e.g., RDL, incline curl) | Flexodeal + Human Muscle Rig (offline workstation render) | Optional education drawer / onboarding / social | High / Free (check LGPL-2.1 attribution if redistributing software; rendered videos are media output) | Purely offline content generation — never run Flexodeal on server/phone. |

### B. Visual Muscle & Recovery Maps
| ID | Use Case | Powered By | Where in Ripe | Effort / Cost | Notes |
| --- | --- | --- | --- | --- | --- |
| UC-05 | **Pre-rendered `"You should feel it in"` target muscle map** (front/back highlighted layers) | Human Muscle Rig (offline SVG exports) | `ExerciseDemoSheet.tsx`, `SwapExerciseModal.tsx` | Low–Med / Free (CC BY 4.0) | **Promoted into v1** (`beginner-exercise-guide` spec) for `ExerciseDemoSheet`; `SwapExerciseModal` remains parked. |
| UC-06 | **Weekly volume & fatigue heatmap** (undertrained / optimal / recovering) | Human Muscle Rig pre-rendered layers + existing weekly sets math | Train tab (`components/workout/train/`) | Medium / Free (CC BY 4.0) | Reuses Ripe's `MAJOR_MUSCLES` volume calculations directly. |
| UC-07 | **Post-workout muscles-worked summary & share card** | Human Muscle Rig pre-rendered layers + `workoutHighlight.ts` | `WorkoutCompletedModal.tsx` | Low–Med / Free (CC BY 4.0) | Fun, clean shareable card (e.g., muscles hit + *"Bench Press +2.5 kg"*). |
| UC-08 | **Live swap muscle-emphasis diff** (e.g., Back Squat → Leg Press vs. RDL) | Human Muscle Rig pre-rendered layers | `SwapExerciseModal.tsx` | Medium / Free (CC BY 4.0) | Shows at a glance which muscles gain or lose emphasis when swapping. |

### C. Injury-Safe & Biomechanics Guidance
| ID | Use Case | Powered By | Where in Ripe | Effort / Cost | Notes |
| --- | --- | --- | --- | --- | --- |
| UC-09 | **Tap-to-pick pain / injury body diagram** replacing plain chips | Human Muscle Rig (simplified SVG/hit-map exported offline) | `components/workout/setup/InjuryPicker.tsx` | Medium / Free (CC BY 4.0) | Maps tapped zones directly onto Ripe's existing `WorkoutInjury` / `contraindications`. |
| UC-10 | **Joint & tendon stress visualizer** explaining *why* an exercise was swapped for safety | Human Muscle Rig pre-rendered tendon/joint overlays | `ExerciseDemoSheet.tsx`, `SwapExerciseModal.tsx` | Medium / Free (CC BY 4.0) | Pairs visually with existing `jointStressTags` (`knee_high_shear`, `lumbar_shear`, `shoulder_impingement`). |
| UC-11 | **Cue-to-anatomy links** (tap cue #2 → lights up target muscle/tendon) | MoveKit cues + Human Muscle Rig layers | `ExerciseDemoSheet.tsx` | Low–Med / Free | Connects plain-English cues directly to where the user should feel tension. |

### D. Catalog Expansion, Voice Logging & AI Authoring
| ID | Use Case | Powered By | Where in Ripe | Effort / Cost | Notes |
| --- | --- | --- | --- | --- | --- |
| UC-12 | **Voice gym-slang alias expansion** (`"skullcrushers"`, `"lat pull"`, `"RDL"`, regional variants) | MoveKit JSON `aliases` (CC BY 4.0) | `shared/planning/voiceWorkoutAliases.ts` | Low / Free | Map onto existing canonical IDs — do not break saved MMKV/Postgres workout history. |
| UC-13 | **Expand `EXERCISE_LIBRARY` (123 → 700+) + finer sub-muscle tags** | MoveKit JSON (CC BY 4.0) | `shared/planning/exerciseLibrary.ts` | Medium / Free | Keep existing 10-group `Muscle` roll-up for weekly volume math + retain `jointStressTags`/`contraindications`. |
| UC-14 | **12–13 language exercise names (i18n)** | MoveKit i18n packs (CC BY 4.0) | `shared/` / future i18n layer | Low / Free | Ready whenever Ripe ships multi-language UI. |
| UC-15 | **Dev/authoring MCP integration** (*"find knee-friendly dumbbell quad exercises"*) | MoveKit MCP (`https://movekit.com/mcp/catalog`) | Local Claude / Codex agent setup | Zero code / Free | Dev workflow tool only; never call MoveKit MCP from prod mobile app. |

### E. Marketing, Onboarding & Content Engine
| ID | Use Case | Powered By | Where in Ripe | Effort / Cost | Notes |
| --- | --- | --- | --- | --- | --- |
| UC-16 | **Short-form Reels / TikTok / App Store video generator** (*"3 moves for upper chest"*, *"Why incline curls stretch the long head"*) | MoveKit + Human Muscle Rig + Flexodeal (offline pipeline) | External marketing pipeline (`scripts/` / separate repo) | High / Mixed | Zero impact on mobile app bundle size or runtime. |
| UC-17 | **Onboarding physique / focus-area picker** (tap muscles you want to prioritize) | Human Muscle Rig simplified front/back SVG | `app/onboarding/` workout setup | Medium / Free | Feeds directly into workout plan generator muscle-volume weighting. |
| UC-18 | **Milestone / PR share cards** | Human Muscle Rig silhouettes + `workoutHighlight.ts` | Share sheet | Low / Free | Complements Ripe's calm, neutral aesthetic without stock photos. |

### F. Dedicated Interactive 3D Viewer (Late / Optional)
| ID | Use Case | Powered By | Where in Ripe | Effort / Cost | Notes |
| --- | --- | --- | --- | --- | --- |
| UC-19 | **Interactive rotate-and-inspect 3D anatomy modal** (isolate muscles, inspect tendons, bend joints) | Decimated Human Muscle Rig GLB + Three.js (`expo-gl` or `react-native-webview`) | Separate modal screen (never inside `LiveWorkout`) | High / Free (CC BY 4.0) | Requires new native deps, aggressive mesh decimation (261 structures is heavy on mid-range Android), and ADB perf/battery testing. |

---

## 3. Recommended Graduation Order (After v1 Beginner Guide Ships)

1. **Wave 1 (Free, highest ROI, zero new native deps):**
   - `UC-15` MoveKit MCP for dev authoring
   - `UC-12` MoveKit gym-slang aliases merged into `voiceWorkoutAliases.ts`
   - `UC-05` + `UC-07` Pre-rendered front/back muscle silhouettes (`human-muscle-rig`) in `ExerciseDemoSheet` & `WorkoutCompletedModal`
2. **Wave 2 (Free, UX differentiator):**
   - `UC-09` Tap-to-pick injury body map (`InjuryPicker.tsx`)
   - `UC-06` Weekly volume / fatigue heatmap on Train tab
   - `UC-08` Live swap muscle-emphasis diff
   - `UC-13` Controlled catalog expansion (adding vetted equipment/injury tags for every imported exercise)
3. **Wave 3 (Paid or heavy media/native work):**
   - `UC-01` + `UC-02` Licensed MoveKit H.264 MP4s on Cloudflare R2 + `expo-video` (or `UC-03` custom offline `human-muscle-rig` loops if preferring $0 licensing)
   - `UC-16` / `UC-04` Offline marketing & biomechanics explainer video pipeline (`human-muscle-rig` + optional `flexodeal`)
4. **Wave 4 (Only if demand justifies native complexity):**
   - `UC-19` Dedicated interactive 3D anatomy viewer modal

---

## 4. Promotion Gate

Before implementing any item above:
1. Create `docs/specs/<feature-name>/{requirements,hld,lld}.md` from `docs/templates/`.
2. Get **Human Validation** sign-off on `requirements.md` (especially for any paid license, new npm dependency, or `shared/` schema expansion).
3. Verify zero watermarked assets and complete CC BY 4.0 attribution entries in `docs/legal/README.md`.
