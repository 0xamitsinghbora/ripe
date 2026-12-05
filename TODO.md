# PRODUCTION READINESS

## Must have before launch

- [ ] Crash reporting: add Sentry (`@sentry/react-native` + Expo plugin, upload source maps on EAS builds) for native crashes, ANRs and symbolicated stack traces
- [ ] React error boundary around the root layout and risky screens (camera, meal) with a retry fallback
- [x] OTA updates via `expo-updates`
- [ ] Minimum app version check / forced update (e.g. in `/v1/me` or `/health`)
- [ ] Privacy policy + terms links on the paywall and in settings
- [ ] Medical disclaimer on body assessment and goals
- [ ] App Store privacy labels + Play Data Safety form (mention PostHog session replay)
- [ ] User data export (GDPR/DPDP); deletion already exists
- [ ] Automated DB backups with a tested restore
- [ ] Uptime + error monitoring for the server
- [ ] Per-user AI cost cap and abuse limits on `/v1/analyze/*`
- [ ] CI pipeline (lint, tsc, tests on each PR)
- [ ] Staging backend + `preview` profile in `eas.json` / internal-track builds

## Retention

- [x] Push notifications (`expo-notifications`): meal reminders, re-engagement nudges, "your plan was updated", measuring-tape reminder (local, planned in `lib/notifications/planner.ts`)
- [x] Health Connect: read steps, active energy, weight, workouts; write nutrition (`lib/health`). Needs the Play Console health declaration before release
- [ ] Apple Health (HealthKit) on iOS
- [x] Streaks + weekly progress reports
- [x] Home-screen widget on Android (calories left, quick log) (`lib/widgets`)
- [ ] iOS home-screen widget (WidgetKit)
- [x] Faster logging: favourites, frequent foods, copy yesterday's meal, save meal as recipe, quick-add calories

## Growth and monetisation

- [ ] Sign in with Apple and Google
- [ ] Store review prompt (`expo-store-review`) after positive moments (goal hit, 7-day streak)
- [ ] Paywall experiments via RevenueCat Offerings / PostHog flags; win-back offers; cancellation survey
- [ ] Referrals / invites + deep link attribution (Branch, AppsFlyer, or UTM into PostHog)

## Quality

- [ ] E2E tests with Maestro: onboarding, photo meal logging, purchase
- [ ] Accessibility: screen-reader labels on icon buttons and charts, dynamic text size
- [ ] Food DB trust: verified foods, report wrong entries, confidence / edit step on AI estimates

## AI meal recognition

- [ ] Enforce reply shape with Gemini `responseSchema` / `responseJsonSchema` per prompt (`server/src/ai/gemini.ts`), not just `responseMimeType`; keep `parseModelJson` as fallback
- [ ] `PHOTO_PROMPT`: list cooking fats (oil, ghee, butter), sauces, gravies and dressings as separate items with estimated grams, even when not visible
- [ ] Add `isFood` to the photo schema; return a clear "not food" error and don't count it against `FREE_PHOTOS_PER_DAY`
- [ ] Use photo `confidence`: when low, surface alternatives prominently in the UI instead of presenting the guess as fact
- [ ] Conditional second-pass check: after FDC resolution, run sanity checks (item > ~800 g, meal > ~2500 kcal, a food came back `unmatched`, confidence < 0.5); only on failure, send photo + resolved items back to the model to confirm or fix
- [ ] Corrections hybrid: keep rules in `applyCorrection.ts` first; when nothing matches, ask the model for edit ops (`add`/`remove`/`scale`/`replace`) on existing items, apply in code and reject ops touching items the user didn't name. Re-send the image for photo meals
- [ ] Add `preparation` per detected item (fried, boiled, raw) and use it in FDC lookup
- [ ] Check the default `AI_MODEL` is a current Flash-tier model (latency)
- [ ] Log user corrections against the model's original output to measure recognition accuracy

## Meal plan

- [x] Recipes for plan meals: steps for the planned portion, the user's kitchen appliances and language, cached for every user (ADR 0003)
- [x] Meals a day: 3, 4 or 5, defaulting to the ideal for the calorie target (`shared/plans/idealMealsPerDay.ts`)
- [ ] Rules engine reads `kitchenAppliances`: skip dishes the kitchen can't make (no hob, no pressure cooker). Today only the recipe adapts
- [ ] Enforce the recipe reply shape with a Gemini response schema, like the photo prompt item above
- [ ] Warm the recipe cache: write recipes for the rules engine's common Indian meals ahead of time (en + hi), so first opens are instant
- [ ] "Save as recipe" for a plan meal, and swap a saved recipe into a plan slot (`lib/db/repositories/recipeRepository.ts`)
