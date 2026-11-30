# 10 — Equipment, session length and regenerate: request fields and client UI

Status: needs-info
Blocked by: 09
Spec: ../spec.md §D4, open questions 2 and 3

## What

- Add `equipment?` and `sessionMinutes?` to `WorkoutPlanRequest` and its zod
  schema. Defaults: full gym, 50 min.
- Client: collect both, store them on the profile or in plan settings, and
  pass them through `generatePersonalizedWorkoutPlan`.
- Add a "Regenerate" action that sends `variant + 1` for both plan types.
  The current variant is read from `generator.variant` on the stored plan.

## Needs

- Where equipment and session length are set: onboarding, plan settings, or
  both.
- Whether plans also change automatically each week.
