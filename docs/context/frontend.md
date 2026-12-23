# Context: Frontend, Navigation & UI Design System

Load this file when editing `app/`, `components/`, `context/`, `lib/ui/`, or Maestro flows.
*(Moved from root `AGENTS.md` to keep the root entrypoint lean while preserving every design rule.)*

## Key Files
- Routes: `app/_layout.tsx`, `app/onboarding/`, `app/auth/callback.tsx`, `app/e2e/seed.tsx`, `app/app/(tabs|add|coach|home|meal|mealItem|mealPlan|settings|workout)/`
- Theme & tokens: `lib/ui/theme.ts`, `lib/ui/tokens.ts`, `lib/ui/fonts.ts`, `lib/ui/screenTestId.ts`
- Shared UI primitives: `components/ui/`
- React contexts: `context/OnboardingContext.tsx`, `context/ThemeContext.tsx`, `context/WorkoutSessionContext.tsx`
- ESLint UI guardrails: `eslint.config.mjs`
- Visual style skill: `.agents/skills/healthos-style/SKILL.md`
- UI specs & wireframes: `docs/ui/`

## Visual Style & Design System
- **Aesthetic:** Calm and neutral in both light and dark — white (or graphite) rounded cards on a quiet canvas (`#F6F6F3` light), soft color only where it carries meaning. **Plus Jakarta Sans** is the only font; no serif, no italic.
- **Main action:** One ink button (`accent`) per screen communicates what to do next.
- **Six semantic color families** (via `useColorFamily`): `protein` (rose), `carbs` (honey), `fat` (blue), `water` (aqua), `train` (lavender), `fiber` (sage). Meal slots reuse them: breakfast = `carbs`, lunch = `fiber`, snack = `protein`, dinner = `train`.
- **Forbidden:** Hard-coded hex colors, `rgb()`/`rgba()` literals, decorative gradients (`expo-linear-gradient`), alternate icon sets (`@expo/vector-icons`, `@tabler/icons-react-native` — use `lucide-react-native` only), and `✦` AI sparkles.
- **Layout hierarchy:** Capture bar (type, speak, snap) sits above four tabs. Lead each screen with the one thing to do next; detail is one tap away.
- **Characters:** The user's character appears in onboarding, goal, progress, milestones, and as the avatar — never as a mascot on every screen. No stock photos.
- **Spacing & radii:** Follow the 4px grid, card radii (`radius.sm/md/lg/full`), `typeScale`, and native safe-area insets.

## Enforced ESLint Guardrails (`eslint.config.mjs`)
In `app/**/*.{ts,tsx}` and `components/**/*.{ts,tsx}`, ESLint **errors** on:
- Hex literal strings (`/#[0-9a-fA-F]{3,8}/`)
- `rgb(` / `rgba(` literals
- Numeric `border*Radius` / `cornerRadius` > 0 (use `radius.*` tokens)
- Numeric `fontSize` (use `Text` variant or `typeScale`)
- Imports of `@tabler/icons-react-native`, `@expo/vector-icons`, `expo-linear-gradient`

Use inline disables only with a documented reason (e.g., `PlateVisualizer.tsx`).

## Screen & Component Rules
- Keep `app/` screens thin: compose `components/<feature>/` + hooks from `lib/<feature>/`. Zero business logic in screens.
- Always check `components/ui/` before creating any new Button, Sheet, Card, or Row.
- Refactor one screen or feature folder at a time; preserve existing hooks, state, and business logic.
- Every screen needs `screenTestId` (`screen-<group>-<route>`) synced with `.maestro/audit/` and `scripts/e2e/flowManifest.ts`.
- **Verification rule:** After UI changes, run `npm run typecheck` and `npm run lint`. Verify on a **local** Android emulator or USB device via ADB (`adb exec-out screencap -p > /tmp/screen.png`). **Never** use Expo cloud builds/emulators (`EAS Simulator`, `@expo/agent-cli`, `smoke`). Check text contrast on colored cards, dark mode, safe-area clipping, and spacing alignment.
