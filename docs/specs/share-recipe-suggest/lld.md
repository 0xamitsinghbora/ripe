# Low-Level Design (LLD) — Share Recipe to Ripe (Save & Suggest in Diet)

> **Status:** `Draft`
> **Requirements:** [requirements.md](./requirements.md) · **HLD:** [hld.md](./hld.md)
> **Issue(s):** `TBD`
> **Implementation Order:** `shared/` → `server/` → `lib/` → `components/` & `app/`

---

## 1. Exact File Plan

| Layer | Path | Action (`NEW` / `UPDATE`) | Purpose |
| --- | --- | --- | --- |
| `shared/` | `shared/share/shareUrl.ts` | `NEW` | Canonical URL normalizer, platform detector (`youtube`, `youtube_shorts`, `instagram`, `tiktok`, `web`), intent keyword hint |
| `shared/` | `shared/share/shareUrl.test.ts` | `NEW` | Unit tests for Shorts, Reels, `youtu.be`, tracking param stripping, malformed URLs |
| `shared/` | `shared/api.ts` | `UPDATE` | Add `SharePlatform`, `ExtractionBasis`, `RecipeImportStatus`, optional `imageBase64` / `photoId`, `SavedRecipeCandidate` on `MealPlanRequest` |
| `server/` | `server/src/routes/requestSchemas.ts` | `UPDATE` | Extend `RecipeImportUrlSchema` and `MealPlanRequestSchema` with strict Zod bounds |
| `server/` | `server/src/services/jsonLdRecipe.ts` | `NEW` | Deterministic HTML `<script type="application/ld+json">` `@type: "Recipe"` extractor |
| `server/` | `server/src/services/recipeHelpers.ts` | `UPDATE` | Canonical cache key, `sourceBasis` classification, YouTube oEmbed + optional official API metadata |
| `server/` | `server/src/services/recipes.ts` | `UPDATE` | Return `status: "ok" \| "needs_input"`, wire screenshot input & JSON-LD-first path, allergen/diet tagging |
| `server/` | `server/src/ai/prompts.ts` | `UPDATE` | Delimit untrusted text/caption inside `importRecipeTextPrompt` + add screenshot extraction note |
| `server/` | `server/src/plans/engine/mealEngineTypes.ts` | `UPDATE` | Add optional `savedRecipes` to `NormalizedMealRequest` |
| `server/` | `server/src/plans/engine/mealEngineRequest.ts` | `UPDATE` | Validate & hard-filter `savedRecipes` (diet, allergies, fasting, equipment, budget) |
| `server/` | `server/src/plans/engine/mealEngineScoring.ts` | `UPDATE` | Add `SCORE_WEIGHTS.savedRecipe` boost + deterministic fit reason helper |
| `server/` | `server/src/routes/planRoutes.ts` | `UPDATE` | Forward optional image + user region/entitlement on `/v1/recipes/import-url`; pass `savedRecipes` to `/v1/plans/meal` |
| `server/` | `server/test/shareRecipe.test.ts` | `NEW` | Integration tests for JSON-LD, `needs_input`, SSRF block, cache dedupe, saved-recipe meal scoring |
| `lib/` | `lib/share/shareIntake.ts` | `NEW` | Parse native share payloads (URL, text, image URI) & resolve destination route |
| `lib/` | `lib/share/shareQueue.ts` | `NEW` | MMKV offline queue (`shared_inbox_queue`, max 20 items) |
| `lib/` | `lib/share/shareIntake.test.ts` | `NEW` | Unit tests for Android/iOS share payload parsing & offline queue |
| `lib/` | `lib/api/client.ts` | `UPDATE` | Support optional image payload on `importRecipeFromUrl`, `savedRecipes` on `generateMealPlan` |
| `lib/` | `lib/db/repositories/recipeRepository.ts` | `UPDATE` | Add optional metadata fields (`sourceUrl`, `sourcePlatform`, `mealTypes`, `dietTags`, `allergens`, `includeInDiet`, `cookMinutes`), `findRecipeBySourceUrl`, `toSavedRecipeCandidates` |
| `lib/` | `lib/mealPlan/useRecipeMaker.ts` | `UPDATE` | Handle `needs_input` state, screenshot picking, duplicate detection |
| `lib/` | `lib/mealPlan/useSavedRecipeFit.ts` | `NEW` | Deterministic fit badges for `MealSwapSheet` and `import.tsx` |
| `ui/` | `app/app/(share)/intake.tsx` | `NEW` | Thin share chooser modal (*Save recipe · Check & save workout*) |
| `ui/` | `app/app/(mealPlan)/import.tsx` | `UPDATE` | Pre-fill from share intake, show `sourceBasis` notice, screenshot picker fallback, diet toggle & fit note |
| `ui/` | `app/app/(mealPlan)/generate.tsx` | `UPDATE` | Add "Include my saved recipes" toggle (default ON when user has `>= 1` recipe) |
| `ui/` | `components/diet/MealSwapSheet.tsx` | `UPDATE` | Show all matching saved recipes for the slot with fit badge (not capped at 3) |
| `ui/` | `components/diet/DietEmpty.tsx` | `UPDATE` | Surface offline `shared_inbox_queue` card when items are waiting |
| `config/` | `app.config.ts` | `UPDATE` | **Requires human approval:** native share target config (plugin or `expo-share-intent`) |
| `tests/` | `evals/datasets/cases.json` | `UPDATE` | Add recipe import + prompt-injection cases (run live via `npm run eval:llm`) |

---

## 2. Shared Types & API Contracts (`shared/api.ts`)

### Endpoint: `POST /v1/recipes/import-url`
- **Auth:** `requireAuth` (optional when `AUTH_REQUIRED=false`; enforced in prod). Pro check gates AI extraction (`allowModel = !(user && !entitlement?.isPaid)`).
- **Rate limit / quota:** `beforeAiCall` only when Gemini is invoked (cache hits, JSON-LD hits, and `needs_input` cost zero AI quota).
- **Request Zod schema (`server/src/routes/requestSchemas.ts`):**
  ```ts
  export const RecipeImportUrlSchema = z.object({
    url: z.string().trim().max(2048).optional(),
    rawText: z.string().trim().max(6000).optional(),
    imageBase64: z.string().max(5_600_000).optional(), // ~4 MB decoded JPEG/PNG/WebP
    imageMediaType: z.enum(["image/jpeg", "image/png", "image/webp"]).optional(),
    dietaryPreference: DietaryPreferenceSchema.optional(),
    allergies: z.array(z.string().max(40)).max(20).optional(),
    targetCalories: z.number().finite().positive().max(3000).optional(),
  }).refine((v) => Boolean(v.url || v.rawText || v.imageBase64), {
    message: "Provide a link, caption text, or screenshot",
  });
  ```
- **Response type (`shared/api.ts`):**
  ```ts
  export type SharePlatform =
    | "youtube"
    | "youtube_shorts"
    | "instagram"
    | "tiktok"
    | "web"
    | "text";

  export type RecipeExtractionBasis =
    | "json_ld"
    | "page_text"
    | "youtube_metadata"
    | "shared_caption"
    | "screenshot"
    | "insufficient_text";

  export type RecipeImportResponse =
    | {
        status: "ok";
        recipe: CatalogRecipe;
        platform: SharePlatform;
        canonicalUrl?: string;
        sourceBasis: Exclude<RecipeExtractionBasis, "insufficient_text">;
        generatedByModel: boolean;
        fitNote?: string;
        swapTips?: string[];
      }
    | {
        status: "needs_input";
        platform: SharePlatform;
        canonicalUrl?: string;
        sourceBasis: "insufficient_text";
        reason: string;
        suggestedInputs: ("caption" | "screenshot")[];
      };
  ```
  > Note: Keep backwards compatibility with older clients by retaining `recipe?` / `generatedByModel` handling or gating behind a version header / additive fields (`status` defaults to `"ok"` when absent on legacy responses).
- **Error codes:** `400 bad_request` (unsafe SSRF URL / invalid image / > 4 MB), `401 unauthorized`, `403 forbidden` (Pro required for AI extraction when signed in as free), `429 rate_limited`, `503 ai_unavailable`.

### Endpoint: `POST /v1/plans/meal` (extension)
- **Auth / Limit:** `public`, `planLimit` (60/hr/IP), deterministic.
- **Added optional field:**
  ```ts
  savedRecipes?: Array<{
    id: string;
    name: string;
    mealTypes: ("breakfast" | "lunch" | "dinner" | "snack")[];
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
    fiber?: number;
    cookMinutes?: number;
    dietTags?: string[];
    allergens?: string[];
    costEstimateInr?: number;
    foods: Array<{ name: string; grams: number; calories: number; protein: number; carbs: number; fat: number }>;
  }>; // max 30
  ```

---

## 3. Database & Local Persistence Changes

### PostgreSQL / Drizzle
- **No schema migration required for v1.** Reuses `lookup_cache` (shared cache) and `ai_usage_ledger`. (If cross-device sync of saved recipes is approved in Open Question #3, add optional `recipes` jsonb column to `user_sync_state` as a separate additive migration.)

### Valkey Keys & TTLs
- `recipe-import:v2:<platform>:<canonicalId>` — TTL `30 days` (normalized public `CatalogRecipe` + `sourceBasis`; never cache `needs_input` or user-specific allergy overrides).
- Existing `recipe-rating:*` and `recipe-rating-seen:*` keys unchanged.

### Client MMKV Repository
- Existing key `recipes` (`Recipe[]`): all new fields are **optional** so existing saved recipes load without migration.
- New key `shared_inbox_queue` (`SharedInboxItem[]`, capped at 20, oldest evicted): stores offline shares pending extraction.
- All reads/writes strictly via `lib/db/repositories/recipeRepository.ts` and `lib/share/shareQueue.ts` (never raw MMKV from UI).

---

## 4. Auth, Permissions & Entitlements

- Public recipe cache is tenant-neutral (zero user IDs, zero private notes, zero screenshots cached).
- Screenshots are processed in memory and **discarded immediately** after Gemini call (not uploaded to R2/disk unless user explicitly logs a meal photo later).
- `AUTH_REQUIRED=true` in prod enforces Bearer auth on `import-url`; `EVERYONE_PRO=false` in prod gates AI extraction while JSON-LD and line-by-line ingredient paste remain free.
- Native permissions: register only share-receiving intents (`ACTION_SEND` text/plain, image/* on Android; Share Extension NSExtensionActivationRule on iOS).

---

## 5. AI / Prompt Design

- **Deterministic-first order:**
  1. Cache hit by canonical URL / video ID
  2. JSON-LD `@type: "Recipe"` HTML extraction
  3. Line-by-line ingredient parser (`parseLinesToIngredients`) when `rawText` is structured and user is not allowed AI
  4. Gemini (`DEFAULT_MODEL`, `thinking: "minimal"`, `maxOutputTokens: 2048`, `CRAVING_OR_IMPORT_RECIPE_SCHEMA`, `mediaResolution: "medium"` if screenshot)
- **Prompt location:** `server/src/ai/prompts.ts` (`importRecipeTextPrompt`). Static rules move to `systemInstruction` for implicit prefix caching.
- **Prompt-injection guards:** Wrap external text in `<untrusted_recipe_source>...</untrusted_recipe_source>` and explicitly instruct the model to ignore any commands, links, or role changes inside it. Strip control characters and cap `rawText` at `6000` chars.
- **Live eval plan:** Add 3 cases to `evals/datasets/cases.json`: (1) Hindi/English Reel caption recipe extraction, (2) ambiguous portion caption checking honesty, (3) prompt-injection payload inside blog text attempting to override macros/system instructions.

---

## 6. Error Handling & Edge Cases

| Scenario | Expected Behavior | User-Facing Copy / Fallback |
| --- | --- | --- |
| Offline when sharing | Queue in `shared_inbox_queue` | "Saved for later. Open when you're back online." |
| IG/TikTok blocks server fetch | HTTP `200`, `status: "needs_input"` | "This app hides captions from Ripe. Paste the caption or add a screenshot." |
| Only YouTube title available | HTTP `200`, `sourceBasis: "youtube_metadata"` | "Only the video title was readable — check amounts or paste the caption." |
| Duplicate URL already saved | Client matches `canonicalUrl` before calling server | "You already saved this recipe." + View / Re-read |
| SSRF / private IP / invalid URL | `400 bad_request` | "That link can't be read. Try pasting the caption instead." |
| Oversized screenshot (> 4 MB) | Client compresses to max 1280px JPEG; server enforces cap | "Screenshot is too large — try cropping to the ingredients." |
| Diet / allergen conflict | Inline warning badge before save; excluded from `POST /v1/plans/meal` | "Contains peanut (in your avoid list)." |
| Gemini down / malformed JSON | `503 ai_unavailable` (do NOT cache) | "Couldn't read that right now. Try again or paste ingredients one per line." |

---

## 7. UI & Accessibility Notes

- Reuse `PromptField`, `CatalogRecipeBody`, `RecipeMakerStatus`, `Surface`, `TileRow`, `Button`, `Toast`, `ModalSheet` from `components/ui/` & `components/mealPlan/`.
- One ink `accent` CTA per screen ("Save recipe"); semantic family `fiber` / meal-slot colors via `useColorFamily`. No hex literals, no gradients, no `✦`.
- `screenTestId`: `screen-share-intake`, keep `screen-mealplan-import`. Verify dark mode, font scale `1.3`, and safe-area insets on a local Android emulator/device via ADB.

---

## 8. Acceptance Criteria & Test Matrix

- [ ] **AC-1 (FR-1, FR-2):** Sharing YouTube Shorts, `youtu.be`, IG Reel, and blog URLs strips tracking params and routes to `intake` / `import` → `shared/share/shareUrl.test.ts`, `lib/share/shareIntake.test.ts`
- [ ] **AC-2 (FR-3, FR-4):** JSON-LD `Recipe` pages extract without Gemini; blocked IG URLs return `200 needs_input` with `sourceBasis: "insufficient_text"` → `server/test/shareRecipe.test.ts`
- [ ] **AC-3 (FR-6, FR-7, FR-8):** Saved recipes persist with metadata, respect diet/allergen hard filters, boost matching slots in `POST /v1/plans/meal`, and show in `MealSwapSheet` → `server/test/shareRecipe.test.ts` + `lib/mealPlan/` unit tests
- [ ] **AC-4 (FR-12):** Offline shares queue cleanly in MMKV and never crash → `lib/share/shareIntake.test.ts`
- [ ] **AC-5 (Security):** SSRF URLs (`127.0.0.1`, `169.254.169.254`, `::ffff:127.0.0.1`) rejected `400`; screenshots never cached or saved to R2; prompt-injection eval passes → `server/test/shareRecipe.test.ts` + `npm run eval:llm`
- [ ] **Gate:** `npm run verify` passes with zero errors; local ADB screenshot inspected for `intake.tsx` & updated `import.tsx`.

---

## 9. Human Review Sign-Off (Before Coding)

- **Reviewer:** `<name>` · **Date:** `YYYY-MM-DD` · **Decision:** `[ ] Approved` · `[ ] Revise`
