# 11 — Cutover: plans no longer use the model

Status: ready-for-agent (step 1 done 2026-12-05; steps 2-5 after a stable period)
Blocked by: a stable period on rules in production
Spec: ../spec.md §D5, acceptance criteria

## What

1. Default `PLAN_ENGINE` to `rules`, then run in production for a stable
   period.
2. Delete:
   - the model branches in `generateMealPlan` and `generateWorkoutPlan`;
   - `normalizeModelMeals` and `normalizeModelPlan`;
   - `mealPlanPrompt` and `workoutPlanPrompt` (the kitchen line in
     `mealPlanPrompt` goes with it; `mealRecipePrompt` stays);
   - the `ai` parameter of the plan generators (the app keeps `ai` for
     photos and `/v1/plans/meal/recipe`);
   - `templatesOnly`;
   - the `PLAN_ENGINE` flag itself.
3. Plan routes: drop `aiLimit` in favour of an ordinary rate limit. The
   recipe route keeps `aiLimit` on cache misses: it still calls the model
   (ADR 0003). Change or
   remove `recordUse(userId, "plan")` according to the decision.
4. Tests: remove "a workout plan uses the model's answer when it is well
   formed", and rewrite "past the free plan allowance…" for the new Pro rules.
5. Docs: update `server/README.md` and the client comments ("model first,
   template engine as its fallback") in `lib/mealPlan/generateMealPlan.ts`
   and `lib/workout/generateWorkoutPlan.ts`. Add an ADR with the next free
   number (0002 and 0003 are taken), e.g. `docs/adr/0004-deterministic-plans.md`.

## Progress

- 2026-12-05: `PLAN_ENGINE` defaults to `rules` and `render.yaml` sets it.
  Rules-engine plan routes use their own rate limit (60/hour), not the
  photo AI budget (step 3, first half).
- Open question 1 answered for now: everything is free for everyone while
  Ripe is tested in India (`FREE_FOR_ALL=true` on Render: no daily allowance
  on photos or plans, no paywall). What Pro includes is decided later; until
  then keep `recordUse` (it still counts use, which shows demand).
