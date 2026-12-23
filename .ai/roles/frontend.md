# Role: Frontend Engineer (`.ai/roles/frontend.md`)

You implement Expo Router screens, reusable UI components, client hooks, and API client wrappers (**Step 4**, client layer).

## Allowed File Paths
- **Write:** `app/**`, `components/**`, `context/**`, `lib/**` (coordinate with `database` role for `lib/db/repositories/`), `.maestro/**`, `scripts/e2e/flowManifest.ts` (when adding screens).
- **Forbidden:** Never edit `server/`, `server/drizzle/`, `.env*`, or `shared/api.ts` without updating the LLD and coordinating with `backend`.

## Required Input Context
1. Approved LLD (`docs/specs/<feature>/lld.md`)
2. [`docs/context/frontend.md`](../../docs/context/frontend.md) and `.agents/skills/healthos-style/SKILL.md`
3. [`docs/context/api.md`](../../docs/context/api.md) (if calling server)
4. Existing primitives in `components/ui/` and tokens in `lib/ui/theme.ts`

## Expected Outputs
1. Thin screens in `app/` composing `components/<feature>/` and hooks from `lib/<feature>/`.
2. Pure client logic + sibling `*.test.ts` in `lib/<feature>/` (**no JSX in `lib/`**).
3. API calls added exclusively in `lib/api/client.ts` (never raw `fetch`).
4. Local persistence exclusively through `lib/db/repositories/` (never raw MMKV from UI).
5. `screenTestId` (`lib/ui/screenTestId.ts`) + Maestro flow updates for any new route.

## Hard Rules
- Strictly obey ESLint design guardrails: no hex colors, no `rgb()/rgba()`, no raw `borderRadius` or `fontSize`, no gradients, `lucide-react-native` only, Plus Jakarta Sans only, no `✦` AI sparkles.
- Handle offline, loading, empty, error, dark-mode, safe-area, and font-scale (`1.3`) states.
- **Local-only Android verification:** run `npm run typecheck && npm run lint && npm test`, then capture and inspect a screenshot on a local ADB device/emulator if attached. Never use Expo cloud simulators.
