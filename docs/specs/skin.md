# Spec: Skin as a goal

**Status:** draft, for review · **Owner:** Amit · **Date:** 2026-12-21

## 1. What it is

The user picks their skin concerns (acne, oily, dry, and so on). Ripe then:

1. **Adjusts the meal plan** to favour foods linked to those concerns, such as low-GI carbs, zinc and omega-3 for acne.
2. **Shows a simple AM/PM routine** made of product *types* (gentle cleanser → niacinamide → light moisturiser → SPF 30+), with no brands.
3. **Lets the coach talk about skin** with the same safety rules as everything else: no diagnosis, no prescriptions, and severe cases go to a dermatologist.

It is **not** a skincare app inside Ripe. There's no new tab, no product catalog, no selfie scan and no routine tracking in v1. Skin is a goal that works through food, which is the thing Ripe is good at.

**Why:** users already connect food with skin ("does milk cause acne?"). Using that link gives users who care about their skin a reason to follow the meal plan, without building or marketing a second product.

## 2. Precedent to copy

Lifestyle conditions (PCOS, hypothyroidism, prediabetes) already follow the path this feature needs. Skin concerns should follow the same path step by step:

| Step | Lifestyle conditions today | Skin concerns (new) |
|---|---|---|
| Type | `LIFESTYLE_CONDITIONS`, `LifestyleCondition` in [shared/domain.ts](../../shared/domain.ts) | `SKIN_CONCERNS`, `SkinConcern` in the same file |
| Profile field | `lifestyleConditions?: LifestyleCondition[]` | `skinConcerns?: SkinConcern[]` |
| Onboarding | [OnboardingSafety.tsx](../../components/onboarding/steps/basics/OnboardingSafety.tsx) | new `OnboardingSkin.tsx`, right after Safety |
| Meal engine | normalised at `mealEngine.ts:274`, scored at `mealEngine.ts:1073` | normalised and scored next to them |
| Coach | `steadyEnergy` suggestion in [lib/coach/persona.ts](../../lib/coach/persona.ts); `conditions` in `useCoachContext.ts` | `clearSkin` suggestion; `skinConcerns` in context |

## 3. Concerns

```ts
export const SKIN_CONCERNS = ["acne", "oily", "dry", "dull", "pigmentation", "sensitive"] as const;
```

| Concern | Label | Sub-label |
|---|---|---|
| `acne` | Breakouts | Spots, pimples, clogged pores |
| `oily` | Oily skin | Shiny by midday |
| `dry` | Dry skin | Tight, flaky or rough |
| `dull` | Dull skin | Tired, uneven glow |
| `pigmentation` | Dark spots | Marks, uneven tone, tan |
| `sensitive` | Sensitive skin | Stings, reddens easily |

- Pick any number, or "None". `oily` and `dry` together is allowed (combination skin), and the routine handles it (§5).
- All of these apply to every sex. No conditions are hidden the way PCOS is.

## 4. Food: what changes in the plan

The pure rules go in **`shared/skin/skinFood.ts`**: `skinFoodFocus(concerns) → SkinFoodFocus`. The server scores foods with it, and the app uses it to explain the plan.

```ts
type SkinFoodFocus = {
  lowGi: boolean;            // prefer high-fibre, low-GI carbs; penalise refined sugary carbs
  milkSoftPenalty: boolean;  // milk only, small penalty; never curd, paneer or cheese
  boostMicros: Array<"zinc" | "omega3" | "vitaminC" | "vitaminA" | "vitaminE">;
  reasons: string[];         // short plain-language lines for the "why" sheet
};
```

| Concern | lowGi | milk | Micros | Evidence (state it honestly in copy) |
|---|---|---|---|---|
| acne | ✓ | ✓ | zinc, omega3 | Moderate for low-GI, weak to moderate for milk |
| oily | ✓ | – | zinc | Weak |
| dry | – | – | omega3, vitaminE | Weak |
| dull | – | – | vitaminC, vitaminA | Weak |
| pigmentation | – | – | vitaminC | Weak. Sunscreen matters far more than food |
| sensitive | – | – | – | None. No change to the plan |

**Engine rules (server):**
- Combine the low-GI rule with the lifestyle block at `mealEngine.ts:1073` through one helper, `prefersLowGi(req)`. That way PCOS plus acne doesn't apply the penalty twice.
- The milk penalty is a small score nudge, never an exclusion. It is **turned off** when the user is vegetarian or vegan and milk is one of their main protein sources. Protein targets always come before skin.
- `boostMicros` feeds the existing micro-focus scoring (`hasMicroFocus`). Calorie and macro targets **don't change**.
- **Water target doesn't change.** The evidence that drinking more water improves dry skin is weak. The coach can mention it, but the target stays what hydration already calculates.

**Never:** cut a food group, promise "clear skin in X days", or call any food "bad for skin".

## 5. Routine: what the card shows

The pure rules go in **`shared/skin/skinRoutine.ts`**: `skinRoutine(concerns, { maternity }) → { am: Step[]; pm: Step[]; notes: string[] }`. Each `Step` is `{ kind, label, detail }`, and the label is always a product type, never a brand.

**Base (always):**
- AM: Cleanser → Moisturiser → **Sunscreen SPF 30+, broad spectrum** (always present, always last)
- PM: Cleanser → Moisturiser

**Per concern (added or swapped in):**

| Concern | Cleanser | AM treatment | PM treatment | Moisturiser |
|---|---|---|---|---|
| acne | Gel or foaming, gentle | Niacinamide | Salicylic acid 2% *or* benzoyl peroxide 2.5%, start on alternate nights | Light, non-comedogenic |
| oily | Gel | Niacinamide | – | Gel or light |
| dry | Cream, non-foaming | – | – | Cream, richer at night |
| dull | Gentle | Vitamin C serum | – | – |
| pigmentation | Gentle | Vitamin C serum | Azelaic acid | – |
| sensitive | Fragrance-free, gentle | **No actives** | **No actives** | Fragrance-free |

**Conflict rules (each one gets a unit test):**
1. `sensitive` removes every active ingredient except plain moisturiser and sunscreen. It wins over all other concerns.
2. Only **one** PM active at a time. If acne and pigmentation are both chosen, use azelaic acid, which helps both.
3. `oily` + `dry` (combination): gel cleanser plus a light moisturiser, with a note to "use a richer cream on dry patches".
4. `maternity` set (pregnant or breastfeeding): swap salicylic acid and benzoyl peroxide for azelaic acid, and add a note: "Check any product with your doctor while pregnant or breastfeeding." Never include retinoids at all.
5. At most **4 steps** in AM and **4** in PM.

**Notes that always show:** "Add one new product every 2 weeks, not all at once." · "Patch test new products on your inner arm first."

## 6. Safety: when to point to a dermatologist

`skinRedFlags` goes in `shared/skin/skinSafety.ts`. The same lines show on the routine screen and are given to the coach prompt.

Show a calm, visible line (not a modal) on the routine screen:

> See a dermatologist if breakouts are painful and deep, leave scars, or don't improve after 3 months, or if a rash or sudden change appears.

Extra rule: if `acne` is chosen, the user is female, and `pcos` is **not** among their lifestyle conditions, the coach may *once* mention that adult acne alongside irregular periods is worth raising with a doctor. Never on the screen and never as a diagnosis.

**The coach never:** diagnoses a skin condition, names a prescription medicine as advice (isotretinoin, tretinoin, oral antibiotics, spironolactone), suggests stopping a prescribed medicine, or rates a specific branded product. These rules go in the server prompt ([server/src/ai/prompts.ts](../../server/src/ai/prompts.ts)) and are covered by a prompt test.

## 7. UI

Follow `.agents/skills/healthos-style/SKILL.md`. **No new colour family.** Skin uses neutral cards. Food lines borrow the existing family for the nutrient they talk about (for example `fat` for omega-3) only where the plan already does that.

### 7.1 Onboarding: `OnboardingSkin` (looks like OnboardingSafety)
- Title "Anything you'd like to help your skin with?" Lead: "Food can help a little. We'll adjust your plan and give you a simple routine."
- Multi-select `ChoiceList` built from §3, plus "None", plus a text button "Skip". Skip leaves `skinConcerns` as `undefined`. "None" saves `[]`.
- Inserted in [planSteps.tsx](../../components/onboarding/planSteps.tsx) right after Safety, shown only when `"skin"` ("Clearer skin") is selected in onboarding motivations ("Why are you really doing this?"). It is optional and never blocks plan creation.

### 7.2 Settings: `app/app/(settings)/skin.tsx`
- Reached from a "Skin" row on the You tab, next to Health, Cycle and Goal. Gated behind **Ripe Pro** (`useEntitlementState().isPaid`); non-Pro users see `ProUpgradeBanner` (`feature="skin"`).
- Top: the same multi-select for editing concerns. Changing it re-plans from the next day, the same way changing lifestyle conditions does.
- Below: **routine card**. AM and PM as two `ListSection`s, each step a `ListRow` (label 16/600, detail 14/500 `textSecondary`), then the notes, then the dermatologist line.
- Then **"How your plan helps"**: 2–4 lines from `skinFoodFocus(...).reasons`, e.g. "More whole grains and dal, fewer refined carbs: may help breakouts."
- `skinConcerns` is `undefined` or empty: show a single prompt card "Add skin concerns" and nothing else.

### 7.3 Where it does **not** show
- Not on Today, not in the capture bar, not as a nudge every day.
- The coach suggestion chip "What can I eat this week for clearer skin?" shows only when `acne`, `oily` or `dull` is chosen, through `pushUnique` in persona.ts.

## 8. Data & privacy

- `skinConcerns` lives in the onboarding/profile data, synced in the same way as `lifestyleConditions`.
- It counts as **health data**. It is never sent to the family API and never shown to the family head (the rule in roadmap Phase 08).
- Add one line to [shared/legal/privacy.ts](../../shared/legal/privacy.ts) under the health-data section.
- Not exportable (see the no-data-export decision).
- Analytics: `skin_concerns_set` with `{ count, concerns }` in [shared/analytics.ts](../../shared/analytics.ts). No free text.

## 9. API contract

- [shared/api.ts](../../shared/api.ts): the meal-plan request profile gets `skinConcerns?: SkinConcern[]`.
- The server normalises it like `lifestyleConditions`: drop unknown values, dedupe, then return `[]` when nothing is valid.
- The coach context gets `skinConcerns` as its own field, kept apart from medical `conditions`.
- No new endpoints.

## 10. Build order (bottom-up, each step typechecks)

| # | Layer | Work | Tests |
|---|---|---|---|
| 1 | `shared/` | `SKIN_CONCERNS` and profile field in `domain.ts`; `shared/skin/skinFood.ts`, `skinRoutine.ts`, `skinSafety.ts`; contract field in `api.ts`; analytics event | `skinFood.test.ts`, `skinRoutine.test.ts`: every concern alone, every pair, sensitive wins, one PM active, maternity swap, ≤4 steps, empty and undefined |
| 2 | `server/` | Normalise `skinConcerns` in `mealEngine.ts`; `prefersLowGi`; milk soft penalty with the vegetarian exception; micro boost; prompt guardrails | Engine: acne plan has lower average GI than baseline at the same kcal and protein; vegetarian acne plan keeps its milk; PCOS + acne penalises once. Prompt: guardrail text present |
| 3 | `lib/` | `lib/skin/useSkin.ts` (read/write concerns through the existing profile store, trigger replan); coach context and `clearSkin` suggestion | `persona` test for the chip |
| 4 | `components/` & `app/` | `OnboardingSkin`, `(settings)/skin.tsx`, `components/skin/SkinRoutineCard.tsx`, You-tab row | Maestro: onboarding skip path still reaches the plan |

**Done when:** `npm run check` is green, and an ADB screenshot of the onboarding step and the skin settings screen in light and dark looks right (contrast, safe areas).

## 11. Out of scope for v1 (possible later)

- Ticking off the routine each day, or streaks for it.
- A "Face" pose in progress photos, which are already on-device only (a good v2 candidate).
- Brand or product recommendations, affiliate links, or a product scanner for skincare.
- AI skin analysis from a selfie. It's a diagnosis risk and a privacy risk.
- Hair, nails, or skin goals tied to the menstrual cycle.

## 12. Decisions (resolved 2026-12-21)

1. **Pro or free?** **Ripe Pro.** Gated via `useEntitlementState().isPaid` and `ProUpgradeBanner` (`feature="skin"`).
2. **Onboarding length:** Show `OnboardingSkin` only when the user picks `"skin"` ("Clearer skin") in onboarding motivations ("Why are you really doing this?"), matching how `event` reveals `OnboardingEventDate`.
3. **Copy review:** **Yes** — dermatologist review of §5 and §6 required before launch.
4. **Region:** **No region complexity for v1** — keep the routine copy uniform across markets for now.
