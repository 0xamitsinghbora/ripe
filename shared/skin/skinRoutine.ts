import { normalizeSkinConcerns, type SkinConcern } from "../domain";

export type SkinStepKind = "cleanser" | "treatment" | "moisturiser" | "sunscreen";

export type SkinStep = {
  kind: SkinStepKind;
  label: string;
  detail: string;
};

export type SkinRoutine = {
  am: SkinStep[];
  pm: SkinStep[];
  notes: string[];
};

const ALWAYS_NOTES = [
  "Add one new product every 2 weeks, not all at once.",
  "Patch test new products on your inner arm first.",
] as const;

const MATERNITY_NOTE = "Check any product with your doctor while pregnant or breastfeeding.";
const COMBO_NOTE = "Use a richer cream on dry patches.";

/**
 * Simple product-type AM/PM routine with no brands and no retinoids.
 * Conflict rules:
 * 1. `sensitive` strips all actives and wins over every other concern.
 * 2. Only one PM active at a time (acne + pigmentation uses azelaic acid).
 * 3. `oily` + `dry` (combination) uses gel cleanser + light moisturiser + patch note.
 * 4. `maternity` swaps salicylic acid / benzoyl peroxide for azelaic acid.
 * 5. At most 4 steps in AM and 4 steps in PM.
 */
export function skinRoutine(
  raw: readonly SkinConcern[] | undefined,
  options?: { maternity?: boolean },
): SkinRoutine {
  const concerns = normalizeSkinConcerns(raw);
  const has = (c: SkinConcern) => concerns.includes(c);
  const isSensitive = has("sensitive");
  const isAcne = has("acne");
  const isOily = has("oily");
  const isDry = has("dry");
  const isDull = has("dull");
  const isPigmentation = has("pigmentation");
  const isCombination = isOily && isDry;
  const isMaternity = options?.maternity === true;

  const notes: string[] = [];

  // Cleanser
  let amCleanser: SkinStep;
  let pmCleanser: SkinStep;
  if (isSensitive) {
    amCleanser = {
      kind: "cleanser",
      label: "Fragrance-free gentle cleanser",
      detail: "Wash with lukewarm water and pat dry",
    };
    pmCleanser = {
      kind: "cleanser",
      label: "Fragrance-free gentle cleanser",
      detail: "Removes sunscreen and dirt without stinging",
    };
  } else if (isCombination) {
    amCleanser = { kind: "cleanser", label: "Gel cleanser", detail: "Mild and non-stripping for combination skin" };
    pmCleanser = { kind: "cleanser", label: "Gel cleanser", detail: "Keeps oily zones clear without drying cheeks" };
  } else if (isAcne) {
    amCleanser = { kind: "cleanser", label: "Gentle gel or foaming cleanser", detail: "Mild wash that avoids harsh scrubbing" };
    pmCleanser = { kind: "cleanser", label: "Gentle gel or foaming cleanser", detail: "Clears sweat, oil and sunscreen" };
  } else if (isOily) {
    amCleanser = { kind: "cleanser", label: "Gel cleanser", detail: "Light foam to cut midday shine" };
    pmCleanser = { kind: "cleanser", label: "Gel cleanser", detail: "Clears oil and sunscreen gently" };
  } else if (isDry) {
    amCleanser = { kind: "cleanser", label: "Non-foaming cream cleanser", detail: "Leaves natural skin oils in place" };
    pmCleanser = { kind: "cleanser", label: "Non-foaming cream cleanser", detail: "Gentle wash without tightness" };
  } else {
    amCleanser = { kind: "cleanser", label: "Gentle cleanser", detail: "Mild daily wash with lukewarm water" };
    pmCleanser = { kind: "cleanser", label: "Gentle cleanser", detail: "Removes sunscreen and build-up" };
  }

  // Treatments (never included when sensitive)
  let amTreatment: SkinStep | undefined;
  let pmTreatment: SkinStep | undefined;

  if (!isSensitive) {
    if (isAcne || isOily) {
      amTreatment = {
        kind: "treatment",
        label: "Niacinamide serum",
        detail: isAcne ? "Helps calm redness and balance oil" : "Helps soften shine during the day",
      };
    } else if (isDull || isPigmentation) {
      amTreatment = {
        kind: "treatment",
        label: "Vitamin C serum",
        detail: "Supports brighter, more even-looking skin under sunscreen",
      };
    }

    if (isAcne && isPigmentation) {
      pmTreatment = {
        kind: "treatment",
        label: "Azelaic acid",
        detail: "One gentle evening step for both breakouts and dark spots",
      };
    } else if (isAcne) {
      if (isMaternity) {
        pmTreatment = {
          kind: "treatment",
          label: "Azelaic acid",
          detail: "Milder breakout option while pregnant or breastfeeding",
        };
      } else {
        pmTreatment = {
          kind: "treatment",
          label: "Salicylic acid 2% or benzoyl peroxide 2.5%",
          detail: "Pick one and start on alternate nights",
        };
      }
    } else if (isPigmentation) {
      pmTreatment = {
        kind: "treatment",
        label: "Azelaic acid",
        detail: "Helps fade uneven marks gradually",
      };
    }
  }

  // Moisturiser
  let amMoisturiser: SkinStep;
  let pmMoisturiser: SkinStep;
  if (isSensitive) {
    amMoisturiser = {
      kind: "moisturiser",
      label: "Fragrance-free moisturiser",
      detail: "Simple barrier support without actives",
    };
    pmMoisturiser = {
      kind: "moisturiser",
      label: "Fragrance-free moisturiser",
      detail: "Calm, simple hydration overnight",
    };
  } else if (isCombination) {
    amMoisturiser = { kind: "moisturiser", label: "Light moisturiser", detail: "Hydrates without heaviness on oily zones" };
    pmMoisturiser = { kind: "moisturiser", label: "Light moisturiser", detail: "Layer a richer cream only on dry patches" };
  } else if (isAcne) {
    amMoisturiser = { kind: "moisturiser", label: "Light, non-comedogenic moisturiser", detail: "Hydrates without clogging pores" };
    pmMoisturiser = { kind: "moisturiser", label: "Light, non-comedogenic moisturiser", detail: "Supports recovery after evening care" };
  } else if (isOily) {
    amMoisturiser = { kind: "moisturiser", label: "Gel or light moisturiser", detail: "Water-light hydration" };
    pmMoisturiser = { kind: "moisturiser", label: "Gel or light moisturiser", detail: "Keeps skin balanced overnight" };
  } else if (isDry) {
    amMoisturiser = { kind: "moisturiser", label: "Cream moisturiser", detail: "Locks in moisture during the day" };
    pmMoisturiser = { kind: "moisturiser", label: "Richer cream moisturiser", detail: "Extra barrier support overnight" };
  } else {
    amMoisturiser = { kind: "moisturiser", label: "Simple moisturiser", detail: "Comfortable daily hydration" };
    pmMoisturiser = { kind: "moisturiser", label: "Simple moisturiser", detail: "Overnight barrier support" };
  }

  // Sunscreen: always present and always last in AM.
  const sunscreen: SkinStep = {
    kind: "sunscreen",
    label: "Sunscreen SPF 30+, broad spectrum",
    detail: isSensitive
      ? "Fragrance-free formula; apply every morning as the last step"
      : isPigmentation
        ? "Most important step for dark spots; reapply when outdoors"
        : "Apply every morning as the last step",
  };

  if (isCombination) notes.push(COMBO_NOTE);
  if (isMaternity) notes.push(MATERNITY_NOTE);
  notes.push(...ALWAYS_NOTES);

  const am: SkinStep[] = [amCleanser, ...(amTreatment ? [amTreatment] : []), amMoisturiser, sunscreen].slice(0, 4);
  const pm: SkinStep[] = [pmCleanser, ...(pmTreatment ? [pmTreatment] : []), pmMoisturiser].slice(0, 4);

  return { am, pm, notes };
}
