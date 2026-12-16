# shared/

Pure TypeScript imported by both the app (`@/shared/...`) and the server (`../../shared/...`).

- No React, React Native, Expo, or Node built-ins. If it needs a platform API, it belongs in `lib/` or `server/src/`.
- `api.ts` is the HTTP contract (types only). Changing a shape here should break both sides' typecheck
  until they agree — that's intended. Change the contract in its own commit first.
- `domain.ts` holds core domain types; `planning/` holds the deterministic meal/workout rules engines
  (also run on-device when the server is unreachable) — same input + `variant` must give the same output.
- Tests live next to code as `*.test.ts` and run with `npm test` from the repo root.
