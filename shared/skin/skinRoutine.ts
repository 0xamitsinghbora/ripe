import { normalizeSkinConcerns, type IndianRegion, type SkinConcern } from "../domain";

export type SkinStepKind = "cleanser" | "treatment" | "moisturiser" | "sunscreen";

export type SkinClimate = "humid" | "dry" | "temperate";

/**
 * Best-effort default climate hint from profile region until the user overrides it.
 * Coastal/monsoon regions default to humid; others default to mild/temperate.
 */
export function inferSkinClimate(input?: {
  indianRegion?: IndianRegion;
  country?: string;
}): SkinClimate {
  if (input?.indianRegion === "south" || input?.indianRegion === "east") {
    return "humid";
  }
  return "temperate";
}

export type SkinToneBand = "very_light" | "light_medium" | "medium" | "deep";

export type SkinStepCadence = "daily" | "alternate_nights" | "2_3x_week";

export type SkinOwnedProduct = {
  id: string;
  stepKind: SkinStepKind;
  label: string;
  /** Optional canonical active key (e.g. `niacinamide`, `azelaic_acid`, `salicylic_acid`). */
  activeKey?: string;
  /** ISO timestamp when the user started using this product. */
  startedAt: string;
};

export type SkinStep = {
  kind: SkinStepKind;
  label: string;
  detail: string;
  activeKey?: string;
  cadence?: SkinStepCadence;
  ownedLabel?: string;
};

export type SkinRoutine = {
  am: SkinStep[];
  pm: SkinStep[];
  notes: string[];
  /** Active ingredient keys currently present in the routine. */
  activeKeys: string[];
  /** True when one or more actives were paused after a reaction. */
  isSteppedDown: boolean;
};

export type SkinRoutineOptions = {
  maternity?: boolean;
  climate?: SkinClimate;
  toneBand?: SkinToneBand;
  fragranceFree?: boolean;
  ownedProducts?: readonly SkinOwnedProduct[];
  /** Active keys temporarily paused after an irritation/reaction log. */
  pausedActives?: readonly string[];
  /** When true, strips all actives into a gentle barrier-recovery routine. */
  gentleOnly?: boolean;
};

export type SkinRampPhase = "patch_test" | "ramp" | "settled";

export type SkinRampStatus = {
  phase: SkinRampPhase;
  daysIn: number;
  daysRemaining: number;
  message: string;
};

export type SkinReactionKind = "stinging" | "dryness" | "breakout" | "redness";

export type SkinStepDownResult = {
  pausedActive: string | null;
  nextPausedActives: string[];
  message: string;
  routine: SkinRoutine;
};

const RAMP_DAYS = 14;
const MS_PER_DAY = 86_400_000;

const ALWAYS_NOTES = [
  "Add one new product every 2 weeks, not all at once.",
  "Patch test new products on your inner arm first.",
] as const;

const MATERNITY_NOTE = "Check any product with your doctor while pregnant or breastfeeding.";
const COMBO_NOTE = "Use a richer cream on dry patches.";
const HUMID_NOTE = "In humid weather, lighter gel textures help avoid heaviness.";
const DRY_CLIMATE_NOTE = "In dry weather, apply moisturiser on slightly damp skin.";
const DEEP_TONE_SPF_NOTE =
  "Sheer, invisible gel/fluid SPF avoids heavy cast and helps keep uneven marks from darkening.";
const FRAGRANCE_FREE_NOTE = "Stick to fragrance-free picks across every step to lower irritation risk.";
const STEPPED_DOWN_NOTE =
  "Actives paused so your skin barrier can calm down. Restart one gently only when irritation clears.";

function normalizeActiveKey(value: string): string {
  return value.trim().toLowerCase().replace(/[\s-]+/g, "_");
}

function ownedForStep(
  ownedProducts: readonly SkinOwnedProduct[] | undefined,
  kind: SkinStepKind,
): SkinOwnedProduct | undefined {
  if (!ownedProducts?.length) return undefined;
  return ownedProducts.find((item) => item.stepKind === kind && item.label.trim().length > 0);
}

/**
 * Simple product-type AM/PM routine with no brands and no retinoids.
 * Conflict rules:
 * 1. `sensitive` (or `gentleOnly`) strips all actives and wins over every other concern.
 * 2. Only one PM active at a time (acne + pigmentation uses azelaic acid).
 * 3. `oily` + `dry` (combination) uses gel cleanser + light moisturiser + patch note.
 * 4. `maternity` swaps salicylic acid / benzoyl peroxide for azelaic acid.
 * 5. Paused actives (from reaction logs) are omitted safely.
 * 6. At most 4 steps in AM and 4 steps in PM.
 */
export function skinRoutine(
  raw: readonly SkinConcern[] | undefined,
  options?: SkinRoutineOptions,
): SkinRoutine {
  const concerns = normalizeSkinConcerns(raw);
  const has = (c: SkinConcern) => concerns.includes(c);
  const isSensitive = has("sensitive");
  const isGentle = isSensitive || options?.gentleOnly === true;
  const isAcne = has("acne");
  const isOily = has("oily");
  const isDry = has("dry");
  const isDull = has("dull");
  const isPigmentation = has("pigmentation");
  const isCombination = isOily && isDry;
  const isMaternity = options?.maternity === true;
  const climate = options?.climate;
  const paused = new Set((options?.pausedActives ?? []).map(normalizeActiveKey));
  const isPaused = (key: string) => paused.has(normalizeActiveKey(key));

  const notes: string[] = [];

  // Cleanser
  let amCleanser: SkinStep;
  let pmCleanser: SkinStep;
  if (isGentle) {
    amCleanser = {
      kind: "cleanser",
      label: "Fragrance-free gentle cleanser",
      detail: "Wash with lukewarm water and pat dry",
      cadence: "daily",
    };
    pmCleanser = {
      kind: "cleanser",
      label: "Fragrance-free gentle cleanser",
      detail: "Removes sunscreen and dirt without stinging",
      cadence: "daily",
    };
  } else if (isCombination) {
    amCleanser = {
      kind: "cleanser",
      label: "Gel cleanser",
      detail: "Mild and non-stripping for combination skin",
      cadence: "daily",
    };
    pmCleanser = {
      kind: "cleanser",
      label: "Gel cleanser",
      detail: "Keeps oily zones clear without drying cheeks",
      cadence: "daily",
    };
  } else if (isAcne) {
    amCleanser = {
      kind: "cleanser",
      label: "Gentle gel or foaming cleanser",
      detail: "Mild wash that avoids harsh scrubbing",
      cadence: "daily",
    };
    pmCleanser = {
      kind: "cleanser",
      label: "Gentle gel or foaming cleanser",
      detail: "Clears sweat, oil and sunscreen",
      cadence: "daily",
    };
  } else if (isOily) {
    amCleanser = {
      kind: "cleanser",
      label: "Gel cleanser",
      detail: "Light foam to cut midday shine",
      cadence: "daily",
    };
    pmCleanser = {
      kind: "cleanser",
      label: "Gel cleanser",
      detail: "Clears oil and sunscreen gently",
      cadence: "daily",
    };
  } else if (isDry) {
    amCleanser = {
      kind: "cleanser",
      label: "Non-foaming cream cleanser",
      detail: "Leaves natural skin oils in place",
      cadence: "daily",
    };
    pmCleanser = {
      kind: "cleanser",
      label: "Non-foaming cream cleanser",
      detail: "Gentle wash without tightness",
      cadence: "daily",
    };
  } else {
    amCleanser = {
      kind: "cleanser",
      label: "Gentle cleanser",
      detail: "Mild daily wash with lukewarm water",
      cadence: "daily",
    };
    pmCleanser = {
      kind: "cleanser",
      label: "Gentle cleanser",
      detail: "Removes sunscreen and build-up",
      cadence: "daily",
    };
  }

  // Treatments (never included when sensitive or gentleOnly)
  let amTreatment: SkinStep | undefined;
  let pmTreatment: SkinStep | undefined;

  if (!isGentle) {
    if (isAcne || isOily) {
      if (!isPaused("niacinamide")) {
        amTreatment = {
          kind: "treatment",
          label: "Niacinamide serum",
          detail: isAcne ? "Helps calm redness and balance oil" : "Helps soften shine during the day",
          activeKey: "niacinamide",
          cadence: "daily",
        };
      }
    } else if ((isDull || isPigmentation) && !isPaused("vitamin_c")) {
      amTreatment = {
        kind: "treatment",
        label: "Vitamin C serum",
        detail: "Supports brighter, more even-looking skin under sunscreen",
        activeKey: "vitamin_c",
        cadence: "daily",
      };
    }

    if (isAcne && isPigmentation) {
      if (!isPaused("azelaic_acid")) {
        pmTreatment = {
          kind: "treatment",
          label: "Azelaic acid",
          detail: "One gentle evening step for both breakouts and dark spots",
          activeKey: "azelaic_acid",
          cadence: "alternate_nights",
        };
      }
    } else if (isAcne) {
      if (isMaternity) {
        if (!isPaused("azelaic_acid")) {
          pmTreatment = {
            kind: "treatment",
            label: "Azelaic acid",
            detail: "Milder breakout option while pregnant or breastfeeding",
            activeKey: "azelaic_acid",
            cadence: "alternate_nights",
          };
        }
      } else if (!isPaused("salicylic_acid")) {
        pmTreatment = {
          kind: "treatment",
          label: "Salicylic acid 2% or benzoyl peroxide 2.5%",
          detail: "Pick one and start on alternate nights",
          activeKey: "salicylic_acid",
          cadence: "alternate_nights",
        };
      }
    } else if (isPigmentation && !isPaused("azelaic_acid")) {
      pmTreatment = {
        kind: "treatment",
        label: "Azelaic acid",
        detail: "Helps fade uneven marks gradually",
        activeKey: "azelaic_acid",
        cadence: "alternate_nights",
      };
    }
  }

  // Moisturiser
  let amMoisturiser: SkinStep;
  let pmMoisturiser: SkinStep;
  if (isGentle) {
    amMoisturiser = {
      kind: "moisturiser",
      label: "Fragrance-free moisturiser",
      detail: "Simple barrier support without actives",
      cadence: "daily",
    };
    pmMoisturiser = {
      kind: "moisturiser",
      label: "Fragrance-free moisturiser",
      detail: "Calm, simple hydration overnight",
      cadence: "daily",
    };
  } else if (isCombination) {
    amMoisturiser = {
      kind: "moisturiser",
      label: "Light moisturiser",
      detail: "Hydrates without heaviness on oily zones",
      cadence: "daily",
    };
    pmMoisturiser = {
      kind: "moisturiser",
      label: "Light moisturiser",
      detail: "Layer a richer cream only on dry patches",
      cadence: "daily",
    };
  } else if (isAcne) {
    amMoisturiser = {
      kind: "moisturiser",
      label: "Light, non-comedogenic moisturiser",
      detail: "Hydrates without clogging pores",
      cadence: "daily",
    };
    pmMoisturiser = {
      kind: "moisturiser",
      label: "Light, non-comedogenic moisturiser",
      detail: "Supports recovery after evening care",
      cadence: "daily",
    };
  } else if (isOily) {
    amMoisturiser = {
      kind: "moisturiser",
      label: "Gel or light moisturiser",
      detail: "Water-light hydration",
      cadence: "daily",
    };
    pmMoisturiser = {
      kind: "moisturiser",
      label: "Gel or light moisturiser",
      detail: "Keeps skin balanced overnight",
      cadence: "daily",
    };
  } else if (isDry) {
    amMoisturiser = {
      kind: "moisturiser",
      label: "Cream moisturiser",
      detail: "Locks in moisture during the day",
      cadence: "daily",
    };
    pmMoisturiser = {
      kind: "moisturiser",
      label: "Richer cream moisturiser",
      detail: "Extra barrier support overnight",
      cadence: "daily",
    };
  } else {
    amMoisturiser = {
      kind: "moisturiser",
      label: "Simple moisturiser",
      detail: "Comfortable daily hydration",
      cadence: "daily",
    };
    pmMoisturiser = {
      kind: "moisturiser",
      label: "Simple moisturiser",
      detail: "Overnight barrier support",
      cadence: "daily",
    };
  }

  // Sunscreen: always present and always last in AM.
  const sunscreen: SkinStep = {
    kind: "sunscreen",
    label: "Sunscreen SPF 30+, broad spectrum",
    detail: isGentle
      ? "Fragrance-free formula; apply every morning as the last step"
      : isPigmentation
        ? "Most important step for dark spots; reapply when outdoors"
        : climate === "humid"
          ? "Lightweight gel/fluid SPF; apply every morning as the last step"
          : "Apply every morning as the last step",
    cadence: "daily",
  };

  // Attach user's owned product labels when present.
  const attachOwned = (step: SkinStep): SkinStep => {
    const owned = ownedForStep(options?.ownedProducts, step.kind);
    return owned ? { ...step, ownedLabel: owned.label.trim() } : step;
  };

  const isSteppedDown = paused.size > 0 || options?.gentleOnly === true;
  if (isSteppedDown) notes.push(STEPPED_DOWN_NOTE);
  if (isCombination) notes.push(COMBO_NOTE);
  if (climate === "humid") notes.push(HUMID_NOTE);
  if (climate === "dry") notes.push(DRY_CLIMATE_NOTE);
  if (options?.toneBand === "deep") notes.push(DEEP_TONE_SPF_NOTE);
  if (options?.fragranceFree && !isGentle) notes.push(FRAGRANCE_FREE_NOTE);
  if (isMaternity) notes.push(MATERNITY_NOTE);
  notes.push(...ALWAYS_NOTES);

  const am: SkinStep[] = [
    attachOwned(amCleanser),
    ...(amTreatment ? [attachOwned(amTreatment)] : []),
    attachOwned(amMoisturiser),
    attachOwned(sunscreen),
  ].slice(0, 4);

  const pm: SkinStep[] = [
    attachOwned(pmCleanser),
    ...(pmTreatment ? [attachOwned(pmTreatment)] : []),
    attachOwned(pmMoisturiser),
  ].slice(0, 4);

  const activeKeys = [
    ...(amTreatment?.activeKey ? [amTreatment.activeKey] : []),
    ...(pmTreatment?.activeKey ? [pmTreatment.activeKey] : []),
  ];

  return { am, pm, notes, activeKeys, isSteppedDown };
}

/**
 * Deterministic irritation rollback: pauses the most recently introduced active
 * (from owned products' `startedAt`, otherwise PM treatment before AM treatment)
 * and rebuilds a gentler routine. Never crashes when no active is present.
 */
export function stepDownRoutine(
  concerns: readonly SkinConcern[] | undefined,
  options?: SkinRoutineOptions & { reaction?: SkinReactionKind },
): SkinStepDownResult {
  const current = skinRoutine(concerns, options);
  const existingPaused = (options?.pausedActives ?? []).map(normalizeActiveKey);

  if (current.activeKeys.length === 0) {
    return {
      pausedActive: null,
      nextPausedActives: existingPaused,
      message:
        "You have no active treatment in this routine. Keep cleansing gently, moisturising, and using SPF — see a dermatologist if irritation persists.",
      routine: skinRoutine(concerns, { ...options, gentleOnly: true }),
    };
  }

  // Pick the most recently introduced active if tracked, otherwise pause PM first.
  const activeSet = new Set(current.activeKeys);
  const recentOwned = [...(options?.ownedProducts ?? [])]
    .filter((p) => p.activeKey && activeSet.has(normalizeActiveKey(p.activeKey)))
    .sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt));

  const targetActive =
    (recentOwned[0]?.activeKey ? normalizeActiveKey(recentOwned[0].activeKey) : undefined) ??
    current.pm.find((s) => s.kind === "treatment" && s.activeKey)?.activeKey ??
    current.am.find((s) => s.kind === "treatment" && s.activeKey)?.activeKey ??
    current.activeKeys[0];

  const nextPausedActives = existingPaused.includes(targetActive)
    ? existingPaused
    : [...existingPaused, targetActive];

  const friendlyName = targetActive.replace(/_/g, " ");
  const reactionLabel =
    options?.reaction === "stinging"
      ? "stinging"
      : options?.reaction === "dryness"
        ? "extra dryness"
        : options?.reaction === "breakout"
          ? "new breakouts"
          : options?.reaction === "redness"
            ? "redness"
            : "irritation";

  return {
    pausedActive: targetActive,
    nextPausedActives,
    message: `Paused ${friendlyName} after ${reactionLabel}. Stick to gentle cleanser, moisturiser, and SPF until your skin calms down.`,
    routine: skinRoutine(concerns, { ...options, pausedActives: nextPausedActives }),
  };
}

/**
 * Calculates 2-week safe ramp / patch-test status for a newly added product.
 */
export function rampStatusFor(startedAtIso: string, nowMs = Date.now()): SkinRampStatus {
  const startedMs = Date.parse(startedAtIso);
  if (!Number.isFinite(startedMs) || startedMs > nowMs) {
    return {
      phase: "patch_test",
      daysIn: 0,
      daysRemaining: RAMP_DAYS,
      message: "Patch test on your inner arm for 24–48 hours before applying to your face.",
    };
  }
  const daysIn = Math.max(0, Math.floor((nowMs - startedMs) / MS_PER_DAY));
  const daysRemaining = Math.max(0, RAMP_DAYS - daysIn);
  if (daysIn < 2) {
    return {
      phase: "patch_test",
      daysIn,
      daysRemaining,
      message: "Patch-test window: watch for stinging, redness, or itching before regular use.",
    };
  }
  if (daysIn < RAMP_DAYS) {
    return {
      phase: "ramp",
      daysIn,
      daysRemaining,
      message: `Ramp day ${daysIn + 1} of ${RAMP_DAYS}. Hold off on adding another new product for ${daysRemaining} more day${daysRemaining === 1 ? "" : "s"}.`,
    };
  }
  return {
    phase: "settled",
    daysIn,
    daysRemaining: 0,
    message: "2-week ramp complete. Safe to introduce one more product if needed.",
  };
}
