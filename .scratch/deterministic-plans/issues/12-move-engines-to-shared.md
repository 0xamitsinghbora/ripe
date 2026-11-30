# 12 — (Optional) Run the plan engines on the device

Status: needs-triage
Blocked by: 11
Spec: ../spec.md §D7

## What

- Move `server/src/plans/engine/*`, `regionalDatabases.ts` and the exercise
  library to `shared/planning/`.
- The server endpoints import from there, so older clients keep working.
- The app calls the engine directly, at least when offline.
- Check the bundle size impact (the food data is about 2k lines).

## Done when

- The same request on device and on the server gives deep-equal content.
  This is a test in the root `npm test`.
