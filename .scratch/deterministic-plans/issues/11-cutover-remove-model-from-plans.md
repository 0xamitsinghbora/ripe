# 11 — Cutover: plans no longer use the model

Status: needs-info
Blocked by: 04, 06, 09, and open question 1
Spec: ../spec.md §D5, acceptance criteria

## What

1. Default `PLAN_ENGINE` to `rules`, then run in production for a stable
   period.
2. Delete:
   - the model branches in `generateMealPlan` and `generateWorkoutPlan`;
   - `normalizeModelMeals` and `normalizeModelPlan`;
   - `mealPlanPrompt` and `workoutPlanPrompt`;
   - the `ai` parameter;
   - `templatesOnly`;
   - the `PLAN_ENGINE` flag itself.
3. Plan routes: drop `aiLimit` in favour of an ordinary rate limit. Change or
   remove `recordUse(userId, "plan")` according to the decision.
4. Tests: remove "a workout plan uses the model's answer when it is well
   formed", and rewrite "past the free plan allowance…" for the new Pro rules.
5. Docs: update `server/README.md` and the client comments ("model first,
   template engine as its fallback") in `lib/mealPlan/generateMealPlan.ts`
   and `lib/workout/generateWorkoutPlan.ts`. Add an ADR,
   `docs/adr/0002-deterministic-plans.md`.

## Needs

Open question 1 answered: what Pro gets for plans once the model is gone.
