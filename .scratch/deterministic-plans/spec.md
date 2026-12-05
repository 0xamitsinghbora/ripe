# Deterministic meal and workout plans

Status: needs-triage

## Goal

Make meal and workout plans with code only, no model. The same request
(plus the same `variant` and engine version) must always return the same
plan. The code must also guarantee things the model never did: calorie and
macro accuracy, no diet or allergy violations, and complete coverage of the
major muscle groups.

Out of scope: photo meal recognition, and `estimateFood` (since removed by ADR 0002) (both still use the
model; they are a separate effort).

## Why

- **Correctness.** A plan has to meet hard numeric and dietary limits. Code
  can enforce them; a model can only be asked to.
- **Reproducibility.** The same input gives the same plan, so it can be
  tested, debugged and explained.
- **Cost and latency.** The model calls take up to 90 s
  (`timeoutMs: 90_000`) and cost money. A deterministic engine runs in
  milliseconds and needs no network, so it could even run on the device
  later.
- **Most of the code exists already.** Every free user, and every request
  where the model fails, already gets a template plan.

## Current state (as of 2026-11-29)

### Wiring

- `POST /v1/plans/meal` and `POST /v1/plans/workout` in
  [server/src/app.ts](../../server/src/app.ts) call `generateMealPlan(ai, …)`
  and `generateWorkoutPlan(ai, …)`. Users with a `plan` allowance get the real
  model; everyone else gets `templatesOnly`, which always rejects, so the
  template engine runs.
- Both routes call `aiLimit(userId)` and `subscriptions.recordUse(userId, "plan")`.
- `POST /v1/plans/meal/swap` is already template-only (`suggestMealSwaps`).
- The client wrappers live in [lib/mealPlan/generateMealPlan.ts](../../lib/mealPlan/generateMealPlan.ts)
  (which also builds `vegDay` with a second `vegetarian` request) and
  [lib/workout/generateWorkoutPlan.ts](../../lib/workout/generateWorkoutPlan.ts).
- Prompts: `mealPlanPrompt` and `workoutPlanPrompt` in `server/src/ai/prompts.ts`.
- Tests: the `describe("plans")` block in [server/test/app.test.ts](../../server/test/app.test.ts),
  plus the allowance test ("past the free plan allowance…").

### Meal template engine: `generateLocalMealPlan` ([mealPlan.ts:657](../../server/src/plans/mealPlan.ts#L657))

Data: about 140 `FoodTemplate`s across 6 cuisine databases in
[regionalDatabases.ts](../../server/src/plans/regionalDatabases.ts). Each has
a category, macros per 100 g, cost per 100 g, allergens and diet tags. The
diet and allergy filter is `isFoodAllowed`.

Algorithm: fixed meal slots per cuisine (`getMealSlotsForCulinary`), each a
list of `{category, fraction}`. For each category it picks
`pool[(slotIdx*2 + catIdx + variant*(catIdx+1)) % pool.length]`. Veg is a
fixed 120 g and fruit a fixed 100 g; protein, grain and fat are sized to
the slot's macro targets. A final pass scales the whole day, clamped to
0.8–1.25×.

Known problems:

1. **Meal names are hard-coded and can contradict the foods.** For example,
   "Traditional Washoku Breakfast (Miso Soup, Steamed Rice, Tofu & Nori)" can
   contain whatever the index happens to pick. The swap path already has
   `nameFromFoods`; the plan path doesn't use it.
2. **Food selection is index arithmetic, not choice.** There is no notion of
   fit, goal or variety. Everyone with the same diet and cuisine gets the
   same foods, and the same food can appear in several meals.
3. **Totals are never checked.** The clamps (0.8–1.25 at day level; 40–320 g
   for protein, 35–280 g for grain, 5–35 g for fat) can leave the day well
   off target, and nothing detects it.
4. **The category fallback is unsafe.** When a category is empty after
   filtering, `getFoodsByCategory` returns *all* allowed foods, so oil can be
   picked as the "protein".
5. **The kosher fix is crude.** When a meat meal contains dairy, the dairy is
   replaced with `nonDairyPool[0]`, always the same food, and its size is
   never re-planned.
6. **Budget is half-used.** A low budget sorts by cost; `moderate` and
   `premium` do nothing. The currency multiplier is a hard-coded 80.
7. **Output can't be reproduced for tests.** `randomUUID()` and `Date.now()`
   are called inside the engine.

### Workout preset engine: `generateWorkoutPlan` ([workoutPlan.ts](../../server/src/plans/workoutPlan.ts))

Data: 8 hard-coded day arrays (`FULL_BODY_DAY_A/B`, `PUSH`, `PULL`, `LEGS`,
`UPPER`, `LOWER`).

Known problems:

1. **`fitnessLevel` is ignored** (it only appears in the notes text). A
   beginner gets the same volume and exercises as an advanced lifter.
2. **`goal` is ignored** (`fat_loss`, `endurance` and `general` only reach
   the model prompt). Only `focus` changes reps and rest.
3. **4-day split bug:** "Day 3 — Upper Body Volume" uses `PUSH_DAY`, so the
   4-day plan has one upper pull day and one upper push day, not two
   balanced upper days.
4. **`6+` workouts map to 5 days**; 1, 6 and 7 days are not supported.
5. **Equipment is fixed** to a full gym (it's hard-coded in the model call
   and assumed by the presets). The session length (50 min) isn't checked.
6. **Exercise names don't match the client's `EXERCISE_CATALOG`**
   ([lib/workout/workoutCatalog.ts](../../lib/workout/workoutCatalog.ts), 53
   exercises with `id`s like `ex-bench-press`), so a planned exercise can't
   be linked to what the user logs.

## Design

### D1. Determinism contract

```
plan = engine(normalizedRequest, variant, ENGINE_VERSION, deps)
```

- **Normalize** the request first: apply defaults, lowercase and sort
  `allergies`, resolve `culinaryPreference: "auto"` to a cuisine, and derive
  `targetMacros` when missing. Everything after this sees only the
  normalized value.
- **Seed** = `hash32(stableStringify(normalizedRequest) + ":" + variant + ":" + ENGINE_VERSION)`.
  - Use a pure-TS hash (cyrb53 or FNV-1a), not `node:crypto`, so the engine
    can move into `shared/` and run on the device later (D7).
  - `stableStringify` sorts object keys.
- **PRNG:** `mulberry32(seed)`. The engine must never call `Math.random`;
  a lint rule or grep test enforces this.
- **Injected deps:** `{ newId: () => string, now: () => number }`. Production
  uses `randomUUID` and `Date.now`; tests use counters. Content must depend
  only on the seed, never on ids or the clock.
- **No floating-point order hazards:** iterate arrays in a fixed order, and
  break sort ties by `name`.
- **Record how a plan was made:** add optional
  `generator?: { engine: "rules"; version: number; variant: number }` to
  `DietPlan` and `WorkoutPlan` in `shared/plans.ts`. It's optional, so older
  synced plans stay valid.
- **`ENGINE_VERSION`** is an integer constant. Bump it whenever output for
  the same input changes on purpose; golden tests then need an explicit
  update.

### D2. Meal engine v2

The pipeline runs per day; `vegDay` is the same pipeline with
`dietaryPreference: "vegetarian"`.

**Step 1: Daily targets.** Use `targetMacros` (as now, `defaultMacros` when
missing), with calories = 4P + 4C + 9F. Split them into slots with the
existing `calorieRatio`s, which already sum to 1.

**Step 2: Meal archetypes (new data; this replaces the hard-coded names).**
Per cuisine and `mealType`, write 3–6 archetypes:

```ts
type MealArchetype = {
  id: string;                       // "in-thali-lunch"
  cuisine: ResolvedCulinary;
  mealType: "breakfast" | "lunch" | "dinner" | "snack";
  /** Food roles to fill, in order. */
  roles: { role: "main_protein" | "second_protein" | "carb_base" | "veg_side" | "fruit" | "fat_add"; categories: FoodCategory[]; optional?: boolean }[];
  /** "{main_protein} & {carb_base} Thali". Names come only from chosen foods. */
  nameTemplate: string;
  diets?: DietaryPreference[];      // undefined = any
};
```

Start by converting each existing slot spec into one archetype (same
categories, same fractions) so v2 output stays close to v1. Add more later
for variety.

**Step 3: Candidate filtering (hard constraints).** For each role:
`isFoodAllowed(food, diet, allergies)` and `category ∈ role.categories`.

- **If nothing is left, drop the role if it's optional; otherwise try the
  next archetype.** Never fall back to "any food" (fixes problem 4).
- **Kosher:** once a meal contains a meat food, dairy is removed from the
  pools for that meal's remaining roles. This is part of filtering, not a
  repair afterwards (fixes problem 5).
- **Jain, halal and pescatarian rules** stay in `isFoodAllowed`, which
  already has unit-testable branches.

**Step 4: Scoring (soft preferences).** Each score is a weighted sum, with
weights in one exported constant:

| Term | Meaning |
|---|---|
| `budgetFit` | Closeness of `costTier` to the request's budget tier: `budget`, `moderate`, or `premium`, with numeric budgets bucketed by locale as today. All three tiers now count (problem 6). |
| `goalFit` | Protein per 100 kcal for `lose`; carb density for `gain`; neutral for `maintain`. Applied to `main_protein` and `carb_base`. |
| `repeatPenalty` | Large if the food is already used today, smaller if it was used in the same slot on the main day (applies to `vegDay`). |
| `avoid` | −∞ for names in the swap `avoid` set (keeps today's swap behaviour). |

**Choice:** sort by score (ties broken by name), take the top `k = 3`, and
pick by a seeded weighted draw. `variant` changes the seed, so
"regenerate" gives a different but still reproducible plan.

**Step 5: Portion solver.** Per meal, find grams `g_i` for the chosen foods
that minimize

```
w_P·(P - P*)² + w_C·(C - C*)² + w_F·(F - F*)²
```

subject to `min_i ≤ g_i ≤ max_i`. The per-role bounds come from one table,
e.g. veg_side 80–200 g, fruit 80–150 g, fat_add 5–30 g, main_protein
60–300 g, carb_base 40–300 g.

- **Method:** projected coordinate descent, with a fixed 50 iterations and
  a fixed food order. This is deterministic and needs no dependencies; with
  at most 6 foods it takes microseconds.
- Then round to 5 g, and to 1 piece for foods with a `unitGrams`, which can
  be added later.
- Weights: `w_P = 3`, `w_C = 1`, `w_F = 1.5`. Protein matters most for
  every goal.

**Step 6: Day repair.** Rounding leaves leftover error. Greedily make ±5 g
steps on the food whose step most reduces the *day's* weighted error, until
no step helps or 20 steps have been made. This replaces the 0.8–1.25 global
scale.

**Step 7: Validation (hard invariants).** If any of these fails, retry with
`subSeed + 1` (at most 8 tries), then return the best attempt and log
`plan_quality_miss`:

- Day kcal within ±5% of target.
- Protein ≥ 95% of target; carbs and fat each within ±12%.
- No food breaks `isFoodAllowed` for the diet and allergies; for kosher,
  no meal contains both meat and dairy.
- Every food's grams are within its role bounds.
- No food name repeats within a day, except staples flagged `allowRepeat`
  (e.g. rice or roti in a cuisine where repeating them is normal).
- A meal's name mentions only foods that are in the meal.

**Step 8: Output.** Same `DietPlan` shape as today: meal `name` from
`nameTemplate`, `aisle` from `AISLE`, cost from `costPer100g`. The
budget-analysis text and `notes` stay template strings (they already are
in v1).

**Swaps** (`suggestMealSwaps`): run steps 2–7 for a single slot, with the
slot's existing macro targets, the `avoid` set, and `variant = 1…12`. This
replaces the current trick of generating a whole fake day and resizing one
meal with `resizeMeal`.

### D3. Workout engine v2

**Exercise library (new data, server side; can later move to shared):**

```ts
type LibraryExercise = {
  id: string;                    // reuse client EXERCISE_CATALOG ids where one exists
  name: string;
  pattern: "squat" | "hinge" | "lunge" | "h_push" | "v_push" | "h_pull" | "v_pull" | "iso_chest" | "iso_delt_side" | "iso_delt_rear" | "iso_biceps" | "iso_triceps" | "iso_quads" | "iso_hams" | "iso_glutes" | "calves" | "core_anti_ext" | "core_rot" | "conditioning";
  primary: Muscle[];             // counts 1.0 set toward the weekly volume
  secondary: Muscle[];           // counts 0.5
  equipment: ("barbell" | "dumbbell" | "machine" | "cable" | "bodyweight" | "kettlebell" | "band")[]; // all needed
  minLevel: "beginner" | "intermediate" | "advanced";
  compound: boolean;
  fatigue: 1 | 2 | 3;            // 3 = heavy axial loading (deadlift, back squat)
  repStyle: "reps" | "seconds" | "per_side";
  cue: string;                   // becomes WorkoutExercise.notes
};
```

Seed it from the existing preset exercises plus the client catalog, about
60–80 entries. Each pattern needs at least one bodyweight option, so a
plan can always be made for any equipment set.

**Split table (deterministic lookup):**

| Days | Beginner | Intermediate / advanced |
|---|---|---|
| 1 | Full body | Full body |
| 2 | Full body A/B | Full body A/B |
| 3 | Full body A/B/A | Push / pull / legs |
| 4 | Upper / lower ×2 | Upper / lower ×2 (balanced upper days, fixing problem 3) |
| 5 | Upper / lower + full | PPL + upper / lower |
| 6 | PPL ×2 (capped at intermediate volume) | PPL ×2 |
| 7 | 6-day plan + an active-recovery or conditioning day | same |

Map `weeklyWorkouts`: `0-2` → 2, `3-5` → 4, `6+` → 6. This fixes problem 4.

**Day templates:** each split day is an ordered list of pattern slots, for
example:

- Upper A: `h_push, h_pull, v_push, v_pull, iso_delt_side, iso_biceps|iso_triceps`.
- Lower A: `squat, hinge, lunge, iso_hams, calves, core_anti_ext`.

Compounds come first.

**Filling slots:**

1. Filter: the user has all the equipment; `minLevel` ≤ the user's level.
2. Score: prefer compound for the first 2 slots, low `fatigue` for
   beginners, and the user's `focus`. Apply a penalty when the same
   exercise already appears this week. When the split repeats a day type
   (A/B), the second copy must pick a different exercise for the same
   pattern if one exists.
3. Pick: sort, break ties by id, take the top 3, then make a seeded
   weighted draw.

**Prescription** comes from a table keyed by `(focus or goal, compound?)`:

| Focus / goal | Compound reps / rest | Isolation reps / rest |
|---|---|---|
| strength | 3–6 / 150–180 s | 8–10 / 90 s |
| hypertrophy | 6–10 / 120 s | 10–15 / 60–75 s |
| fitness / endurance / fat_loss | 10–12 / 75 s | 12–15 / 45–60 s |
| general | 8–10 / 90 s | 10–12 / 60 s |

`goal` takes priority over `focus` for `fat_loss` and `endurance`; this
fixes problem 2.

**Volume control:** the weekly target sets per major muscle depend on
level: beginner 8–10, intermediate 10–14, advanced 14–20.

- Start each exercise at 3 sets. Add or remove sets (2–5 per exercise),
  isolation first, until every major muscle is within its range.
- Count primary sets as 1 and secondary as 0.5.

**Session-time budget:** estimate each exercise at
`sets × (workSeconds + rest) + 60 s` changeover, plus a 5 min warm-up.

- Over `sessionMinutes` (default 50): drop the last isolation slot, then
  reduce sets, until it fits.
- Never drop the first 2 compounds.

**Validation (hard invariants; on failure retry the next sub-seed, at most
8 times):**

- Every major muscle (chest, back, shoulders, quads, hamstrings, glutes) is
  trained ≥ 2× per week when days ≥ 3, and ≥ 1× otherwise.
- Weekly sets are within the level's range ± 2.
- No two consecutive training days both contain a `fatigue: 3` hinge.
- Every session fits within `sessionMinutes`.
- Every exercise's equipment is available, and `minLevel` ≤ level.

**Output:** the same `WorkoutPlan` shape. Day `name` and `focus` are built
from the split day template; `notes` is the plan summary from templates.
Optionally add `exerciseId` to `WorkoutExercise` (optional field, sync-safe)
so the client can link a planned exercise to `EXERCISE_CATALOG`.

### D4. Request changes (`shared/api.ts`; all optional and backwards compatible)

- `MealPlanRequest.variant?: number`: 0 is the default plan; regenerate
  sends `+1`.
- `WorkoutPlanRequest.variant?: number`
- `WorkoutPlanRequest.equipment?: Equipment[]`: default is a full gym (today's
  behaviour).
- `WorkoutPlanRequest.sessionMinutes?: number`: default 50, clamped to 20–120.

Add these to the zod schemas (`MealPlanSchema` and `WorkoutPlanSchema` in
`app.ts`).

Added since (2026-12-06):

- `MealPlanRequest.mealsPerDay` may be 5 (it was 3 or 4). `DAY_SLOTS[5]`
  in `engine/mealArchetypes.ts` is breakfast, mid-morning snack, lunch,
  evening snack, dinner; outputs for 3 and 4 are unchanged, so
  `MEAL_ENGINE_VERSION` stayed. Values above 5 give 5, below 3 give 3.
  The app sends the user's pick or, by default, `idealMealsPerDay`
  (`shared/plans/idealMealsPerDay.ts`): 3 below 2100 kcal, 4 from 2100
  kcal or when gaining, 5 from 2800 kcal.
- `ProfileData.kitchenAppliances` travels in `profile`. Only the model's
  `mealPlanPrompt` and the recipe prompt read it; the rules engine
  doesn't (see D7).

### D5. Cutover

- Add the env flag `PLAN_ENGINE = "rules" | "model"` in `server/src/env.ts`,
  defaulting to `model` until the engine tickets land, then `rules`. The
  routes pick the engine from it, so cutover and rollback need only a
  config change.
- After a stable period on `rules`:
  - Delete the model branch in `generateMealPlan` and `generateWorkoutPlan`,
    `normalizeModelMeals`, `normalizeModelPlan`, and the two prompts.
  - The functions stop taking `ai`.
  - Remove `aiLimit` from the plan routes. Keep an ordinary rate limit.
- Subscription semantics: `recordUse(userId, "plan")` and the `plan`
  allowance no longer gate a model. **This needs a product decision**
  (see the open questions).

### D6. Testing strategy (`tsx --test`, no new dependencies)

1. **Determinism test:** for every case in the matrix, generate twice with
   counter-based `deps` and check that the results are deep-equal. Also
   generate with a different `newId` implementation and check the content
   still matches (ids excluded).
2. **Invariant matrix:** 6 cuisines × 9 diets × 3 goals × {3, 4} meals ×
   3 budgets × 3 calorie levels {1400, 2200, 3200} = 2,916 meal cases.
   Assert every D2 step 7 invariant. For workouts: days 1–7 × 3 levels ×
   4 focuses/goals × 3 equipment sets (full gym, dumbbells + bodyweight,
   bodyweight only) = 252 cases; assert the D3 invariants. Runtime target
   under 5 s.
3. **Golden snapshots:** about 12 representative cases written to
   `server/test/golden/*.json`. A diff fails the test unless
   `ENGINE_VERSION` was bumped and the snapshots regenerated with
   `UPDATE_GOLDEN=1`.
4. **Unit tests:** portion solver (feasible and infeasible bounds), kosher
   filter, seeded draw, split table, time budget.
5. **Route tests:** update `app.test.ts`. Plans no longer depend on the fake
   model. The test "a workout plan uses the model's answer" is removed at
   final cutover.
6. **Quality report script:** `server/scripts/planReport.ts` runs the
   matrix and prints:
   - mean and max kcal error, protein hit rate;
   - distinct foods per plan, and distinct meal names per cuisine;
   - mean session minutes;
   - weekly sets per muscle.

   Run it on v1 first (the baseline) and attach the output to ticket 01.

### D7. Later (not required for cutover)

- **Move the engines into `shared/planning/`** so the app makes plans
  offline, with no server round trip. The pure hash and PRNG from D1 make
  this possible. Keep the endpoint for older clients.
- **A 7-day meal rotation** instead of one repeated day: `variant = dayIndex`
  with a cross-day repeat penalty.
- **Progressive overload** from logged sets: suggested weights from
  `calculateOneRepMax`, on the client.
- **Link `FoodTemplate`s to FDC ids** so plan macros match logged macros
  exactly.
- **Plan with the user's kitchen** (`ProfileData.kitchenAppliances`): leave
  out archetypes that need a hob or pressure cooker the kitchen doesn't
  have. Today only recipes adapt (ADR 0003).

## Acceptance criteria (for the whole effort)

- No plan route calls the model; `PLAN_ENGINE=rules` is the default.
- The determinism test passes across the full matrix.
- 100% of the meal matrix meets the D2 invariants, or is logged and listed
  in the report as infeasible with a reason (e.g. jain + nut allergy +
  3,200 kcal).
- 100% of the workout matrix meets the D3 invariants.
- No meal name refers to a food that isn't in the meal.
- p99 generation time is under 20 ms per plan on the server.
- Existing synced plans still load: shape changes are optional fields only.

## Open questions (product)

1. **What does Pro get for plans once the model is gone?** *For now
   (2026-12-05): nothing is paywalled; everything is free for everyone
   during the India test (`FREE_FOR_ALL`). Decide later.* Options:
   - Unlimited regenerate (`variant`) for Pro and 1 per day for free.
   - Pro-only extras: a 7-day rotation, equipment and session-length
     settings, progression.
   - Plans free for everyone, so Pro is about photo logging only.

   This decides what happens to the `plan` `UsageKind` and its allowance
   test.
2. **Should a plan change every week automatically** (`variant` = ISO week),
   or only when the user taps regenerate?
3. **Where do equipment and session length come from:** onboarding, plan
   settings, or both? The client UI is needed for ticket 10.

## Tickets

See `issues/`. Order and dependencies:

```
01 baseline ─┐
02 foundation ┼─> 03 meal filter/score ─> 04 meal solver+validate ─> 05 meal names/archetypes ─> 06 swaps+vegDay
             └─> 07 exercise library ─> 08 splits+slots ─> 09 prescription/volume/validate ─> 10 request fields + client
04,06,09 ──> 11 cutover (needs open question 1)
11 ──> 12 move to shared/ (optional)
```
