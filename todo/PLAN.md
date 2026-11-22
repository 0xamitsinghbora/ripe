# USDA API → Bundled Local Database

Replace the live USDA FoodData Central API with a bundled, offline copy of the
data the app actually uses. Same source data, no network, no user API key.

## Why

The FDC API is a read interface over a static, versioned dataset that USDA
publishes as bulk CSV/JSON downloads, released into the public domain under
[CC0 1.0](https://fdc.nal.usda.gov/api-guide.html). Every `searchFoods` +
`getFood` pair in `lib/meal/pipeline.ts` fetches rows that could have shipped in
the bundle.

What this buys:

- **Offline.** Photo and text logging stop needing a network. Only barcode
  scanning (Open Food Facts) remains online.
- **No API key.** Onboarding drops its highest-friction step — "go register on a
  government website and paste an emailed key."
- **Deterministic.** Catalog entries resolve to a pinned `fdcId` chosen at build
  time instead of being re-guessed by a live text search on every scan.
- **Faster.** A dish with six components currently fires ~12 sequential HTTP
  calls with a 250 ms spacer between them. It becomes ~12 primary-key lookups.
- **Simpler.** Deletes rate-limit spacing, retry/backoff, the walk-candidates-
  until-one-resolves loop, and the 75%-resolved dish fallback.

`lib/db/types.ts` already documents this as the intended design: *"Read-only USDA
FDC food database (+ embeddings) -> bundled SQLite."* The API client is the part
that deviated.

## Scope

**In scope:** everything reached through `lib/usda/*` — food search and per-100g
nutrient lookup for photo recognition, free-text entry, and corrections.

**Out of scope:** Open Food Facts barcode lookup (`lib/off/*`). Branded catalogs
are millions of rows that change weekly and are not bundleable. It stays online
and unchanged.

**Also unchanged:** CLIP recognition (`lib/vision/*`), portion priors,
`parseDescription`, `computeHealthScore`, the scale reader. None of them touch
USDA.

## Data

### Source

The FDC "Full Download" CSV bundle. Relevant tables (confirm exact filenames
against the current release before writing the script):

| File | Use |
| --- | --- |
| `food.csv` | `fdc_id`, `description`, `data_type`, `food_category_id` |
| `food_nutrient.csv` | `fdc_id`, `nutrient_id`, `amount` — the bulk of the data |
| `nutrient.csv` | nutrient ids and units, for validating against `nutrientIdMap` |
| `food_category.csv` | category descriptions |

Data types kept: `foundation_food`, `sr_legacy_food`, `survey_fndds_food` —
matching the `DATA_TYPES` filter already in `usdaClient.ts`. `branded_food` is
excluded (that role belongs to OFF).

### Projection

`FdcRawNutrients` declares ~250 fields, but only ~35 are read downstream:

- `lib/food/getFoodNutrients.ts` — fiber, sugars, saturated/mono/poly/trans fat,
  cholesterol, leucine, isoleucine, valine, tryptophan, vitamins A/B12/B9/C/D/E/K,
  sodium, potassium, magnesium, calcium, iron, zinc, water, caffeine, alcohol
- `lib/nutrition/computeHealthScore.ts` — the same set plus `vitaminDD2D3`,
  `vitaminA`, `folateTotal`, `protein`
- `lib/meal/rankCandidates.ts` — macros only

Ship only those. Everything else is dead weight.

Nutrients are normalized to **grams** at build time, matching what
`mapUsdaFood.detailNutrients` does today — `computeHealthScore`'s sodium
thresholds (`0.09` for 90 mg) depend on this convention. The `energy` field is
deliberately not trusted for calories; `macrosToKcal` derives them, because FDC
mixes kcal and kJ across rows.

### Expected size

Roughly 15k rows (SR Legacy ~7.8k, FNDDS ~7k, Foundation a few hundred —
approximate, confirm from the download). At ~35 values per row:

- SQLite with an FTS index: ~6–8 MB
- Trimmed binary asset (Float32 nutrient block + string table): ~2–3 MB
- Catalog-pinned rows only (~300 unique queries): under 100 KB

Any of these is acceptable in an app bundle. **Decision needed** — see Open
questions.

## Target architecture

```
lib/food/
  foodDatabase.ts      loads the bundled asset once, caches the handle
  foodRepository.ts    searchFoods(query, limit) / getFood(fdcId)
                       — same signatures as lib/usda/usdaClient.ts
  nutrientProjection.ts shared row → FdcRawNutrients mapping

scripts/build-food-db/
  download.ts          fetch + unzip the FDC release
  build.ts             join, filter, project, emit asset + manifest
  pinCatalog.ts        resolve every FOOD_CATALOG query to an fdcId
  verify.ts            compare local resolutions against the live API

assets/food/
  foods.db (or foods.bin)
  manifest.json        FDC release date, row count, schema version
```

`foodRepository` intentionally mirrors `usdaClient`'s exports so `pipeline.ts`
changes one import line during the swap and can be pointed back for comparison.

### Catalog pinning

The highest-value change. Today: photo → CLIP label → live text search →
`rankCandidates` heuristics → hope the winner's detail record doesn't 404.

After pinning, `CatalogEntry` gains an optional `fdcId`, and dish `components`
gain one too:

```ts
{ label: "raw chicken breast", query: "chicken breast, raw", fdcId: 171077, grams: 174, kind: "ingredient" }
```

`pipeline.ts` uses the pinned id when present and falls back to local search
otherwise. `rankCandidates` survives, but only for free-text entry and
corrections — which is the one place fuzzy matching is genuinely needed.

Pinning is generated by the script, then **reviewed by hand once**. The scar
tissue in `rankCandidates` (`DERIVATIVE_MARKERS`, `headBonus`, the caesar-salad-
to-dressing fix) exists because nobody has ever checked which row a catalog entry
actually lands on. This is the check.

### Local search

For free-text queries, `rankCandidates` needs candidates. Build a token → fdcId
inverted index over descriptions at build time, keyed on the same tokenizer
`rankCandidates` uses so scoring stays consistent. Retrieve the top ~50 by token
overlap, hand them to `rankAcceptableCandidates` unchanged.

FTS5 handles this natively if we go the SQLite route.

## Phases

Ordered so the app stays working throughout, and so the local path is proven
against the API before the API is removed.

### Phase 1 — Data pipeline

Build `scripts/build-food-db/`. Download the FDC release, join and filter, project
to the ~35 nutrients, emit the asset plus a manifest recording the FDC release
date and row count.

Done when: the asset builds reproducibly from a clean checkout and a spot-check
of ten known foods matches the API response byte for byte after normalization.

### Phase 2 — Local repository

Add `lib/food/foodDatabase.ts` and `lib/food/foodRepository.ts` exposing
`searchFoods` / `getFood`. Move the nutrient projection out of
`lib/usda/mapUsdaFood.ts` into `nutrientProjection.ts`, shared between the build
script and the runtime so they cannot drift.

Done when: `foodRepository` satisfies the same call sites as `usdaClient`, with
nothing wired up yet.

### Phase 3 — Verification harness

`scripts/build-food-db/verify.ts` resolves every `FOOD_CATALOG` query and every
dish component through both paths — live API and local DB — and reports
divergence in chosen `fdcId` and in resulting kcal/macros per 100 g.

This is the gate. It runs while the API still works, which is the only window in
which it can run at all.

Done when: divergences are either zero or individually explained. Expect a
handful where the local index picks a *better* row than the API's relevance
ranking; those get pinned.

### Phase 4 — Swap

Point `pipeline.ts` at `foodRepository`. Use pinned `fdcId`s where present.
Delete, in `pipeline.ts`:

- `USDA_CALL_SPACING_MS` and the `sleep` calls
- the sequential-not-parallel search loop and its comment
- the walk-ranked-candidates-until-detail-resolves loop (local lookups don't 404)
- the `resolvedEnough >= 0.75` dish fallback in `resolveEntryToMealItems`

Keep `lib/usda/*` on disk but unreferenced, so Phase 3 can be re-run.

Done when: airplane mode, take a photo, get a logged meal with correct nutrients.

### Phase 5 — Remove the API and its UI

Delete:

- `lib/usda/usdaClient.ts`
- `lib/usda/usdaSignup.ts`
- `components/usda/UsdaKeySetup.tsx`
- `app/app/(settings)/apiKey.tsx`
- `components/onboarding/steps/end/OnboardingApiKeys.tsx`

Edit:

| File | Change |
| --- | --- |
| `lib/db/repositories/settingsRepository.ts` | drop `getUsdaApiKey`, `setUsdaApiKey`, `hasUsdaApiKey`, `hasAllApiKeys`, the `USDA_API_KEY` constant, and the now-unused `getKey`/`setKey` + `expo-secure-store` import |
| `context/OnboardingContext.tsx` | drop `apiKeysReady`, `setApiKeysReady`, the `hasAllApiKeys` effect |
| `components/onboarding/Onboarding.tsx` | remove the `api-keys` step from the step list |
| `app/app/(tabs)/profile.tsx` | remove the "API Key" settings link |
| `lib/meal/config.ts` | drop `MISSING_USDA_KEY`; rewrite the module docstring — there is no network dependency left in this pipeline |
| `app/app/(meal)/meal.tsx` | drop the `MISSING_USDA_KEY` error branch |
| `app/app/(meal)/fix-meal.tsx` | same |
| `lib/meal/analyzeMeal.ts` | docstring: nutrients come from the bundled database |
| `lib/db/types.ts` | docstring already correct; confirm |

Migration note: existing users have a key in the OS keychain. Delete it on first
launch of the new version rather than orphaning it.

Done when: `npx eslint .` and `tsc` pass, and no reference to `usda` remains
outside comments crediting FDC as the data source.

### Phase 6 — Data refresh path

Document how to rebuild against a newer FDC release: run the script, review the
pin diff, commit the asset. FDC ships roughly twice a year and whole-food
nutrient values are stable, so per-release-in-the-app-store is sufficient. No
runtime update mechanism.

## Coverage: does this hold for "all global foods"?

**Raw ingredients — yes, fully.** Foundation and SR Legacy cover essentially
every raw commodity, and those rows are lab-analysed and stable. A bundled
snapshot is as good as a live query, and pinning makes it better, since the
correct row is chosen once by a human instead of by relevance ranking on every
scan. This is also the path the app already steers users toward (see the
`RAW_INGREDIENT_BIAS` reasoning in `identifyFood.ts` and the ingredient-first
comments in `foodCatalog.ts`).

**Prepared and regional dishes — no change.** FNDDS is US-centric and thin on
non-Western dishes. But that is a property of the *source data*, not of the
transport: the API returns the same rows. Bundling loses nothing here. The
existing mitigation — decomposing dishes into raw components — is the right one
and gets more reliable offline, because component lookups can no longer be
dropped by a rate limit.

**Branded products — unaffected.** Still Open Food Facts, still online.

**What is genuinely lost:** live USDA updates between app releases. For a
nutrient table on whole foods, that is an acceptable trade.

## Verification

- Phase 3 dual-path comparison across all ~300 catalog queries and components
- Ten hand-checked foods against fdc.nal.usda.gov values, covering a Foundation
  row, an SR Legacy row, an FNDDS row, and at least one high-sodium and one
  fortified item (the unit-normalization traps)
- Health scores unchanged for a fixed set of foods before and after
- Airplane-mode end-to-end: photo, free text, correction, alternative swap
- Bundle size delta recorded before and after
- `npx eslint .` and `tsc` clean

## Rollback

Phases 1–3 add files and change no behavior. Phase 4 is a one-line import swap
and is trivially reversible while `lib/usda/*` remains on disk. Phase 5 is the
only irreversible step and should land as its own commit, after Phase 4 has been
exercised on a device.

## Open questions

1. **SQLite vs. plain asset.** `expo-sqlite` is not currently a dependency.
   SQLite gives FTS5 for free-text search and lazy row loading; a bundled binary
   avoids a native dependency and matches the app's existing "load an asset,
   keep it in memory" pattern (`catalogEmbeddings.ts`). At ~15k rows, memory is
   not the deciding factor — search quality is. Leaning SQLite, since `types.ts`
   already assumes it.
2. **Full dataset or catalog-pinned subset?** Pinned-only is ~100 KB but leaves
   free-text entry with nothing to search. Full is ~6–8 MB and makes manual entry
   strictly better than today. Leaning full.
3. **Include FNDDS?** It roughly doubles row count and is modelled rather than
   analysed data (already discounted to `0.88` in `DATA_TYPE_WEIGHT`). It is
   however where most prepared-dish rows live, which the dish-level fallback
   relies on. Leaning include.
4. **Attribution.** USDA asks (does not require) that FDC be credited as the data
   source. Worth a line in the app's about screen.
