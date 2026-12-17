import { KITCHEN_APPLIANCES, type KitchenAppliance, type WorkoutInjury } from "../domain";
import type { ParsePlanConstraintsResponse, ParseWorkoutConstraintsResponse } from "../api";
import { EXERCISE_LIBRARY, isExerciseSafeForInjuries, type Pattern } from "./exerciseLibrary";

export const INJURY_PATTERN_FALLBACK: Partial<Record<Pattern, Pattern[]>> = {
  squat: ["iso_quads", "iso_glutes"],
  lunge: ["iso_glutes", "iso_quads"],
  hinge: ["iso_hams", "iso_glutes"],
  v_push: ["iso_delt_side", "iso_delt_rear"],
  h_push: ["iso_chest", "iso_triceps"],
  v_pull: ["h_pull", "iso_delt_rear"],
  h_pull: ["v_pull", "iso_delt_rear"],
};

function clampInt(value: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, Math.round(value)));
}

/** Daily NEAT step floor paired with diet calories. */
export function computeStepFloor(profile?: { activityLevel?: string; dailyMovement?: string }): number {
  if (profile?.dailyMovement === "desk" || profile?.activityLevel === "sedentary") return 9000;
  if (profile?.activityLevel === "lightly_active" || profile?.dailyMovement === "walking") return 8500;
  return 8000;
}

/** Deterministic offline fallback parser for natural-language dietary/kitchen notes. */
export function parsePlanConstraintNote(note: string, isIndianRegion = true): ParsePlanConstraintsResponse {
  const lower = note.toLowerCase();
  const avoidFoods: string[] = [];
  const candidates = [
    "onion", "garlic", "paneer", "tofu", "soya", "soy", "egg", "eggs", "chicken",
    "fish", "mushroom", "curd", "milk", "peanut", "peanuts", "oats", "rice", "roti", "wheat",
  ];
  for (const term of candidates) {
    if (new RegExp(`\\b(no|without|avoid|skip|don'?t\\s+eat|dislike)\\b[^.,;]{0,32}\\b${term}\\b`, "i").test(note)) {
      if (!avoidFoods.includes(term)) avoidFoods.push(term);
    }
  }
  if (/onion\s*(?:and|\/|&)\s*garlic/i.test(note)) {
    for (const term of ["onion", "garlic"]) if (!avoidFoods.includes(term)) avoidFoods.push(term);
  }
  const dayMap: [RegExp, number][] = [
    [/\bsunday/i, 0],
    [/\bmonday/i, 1],
    [/\btuesday/i, 2],
    [/\bwednesday/i, 3],
    [/\bthursday/i, 4],
    [/\bfriday/i, 5],
    [/\bsaturday/i, 6],
  ];
  const meatFreeWeekdays: number[] = [];
  if (/(veg(?:etarian)?\s+on|no\s+(?:meat|non-?veg|chicken|egg)|fasting\s+on)/i.test(note)) {
    for (const [rx, d] of dayMap) if (rx.test(note)) meatFreeWeekdays.push(d);
  }
  let kitchenAppliances: KitchenAppliance[] | undefined;
  if (/\b(?:only|just)\b[^.,;]{0,25}\bkettle\b/i.test(lower)) {
    kitchenAppliances = ["kettle"];
  } else if (/\bno\s+stove\b|\bhostel\b|\bpg\b/i.test(lower)) {
    kitchenAppliances = lower.includes("microwave") ? ["kettle", "microwave"] : ["kettle"];
  } else {
    const mentioned = KITCHEN_APPLIANCES.filter((a) => lower.includes(a.replace("_", " ")));
    if (/\bonly\b/.test(lower) && mentioned.length > 0) kitchenAppliances = mentioned;
  }
  const summaryParts: string[] = [];
  if (avoidFoods.length > 0) summaryParts.push(`Avoid: ${avoidFoods.join(", ")}`);
  if (meatFreeWeekdays.length > 0) summaryParts.push(`Veg days updated (${meatFreeWeekdays.length})`);
  if (kitchenAppliances) summaryParts.push(`Appliances: ${kitchenAppliances.join(", ")}`);
  return {
    avoidFoods,
    ...(meatFreeWeekdays.length > 0 ? { meatFreeWeekdays } : {}),
    ...(kitchenAppliances ? { kitchenAppliances } : {}),
    summary:
      summaryParts.length > 0
        ? summaryParts.join(" · ")
        : isIndianRegion
          ? "No explicit exclusions or appliance changes detected."
          : "No dietary constraint changes detected.",
    generatedByModel: false,
  };
}

/**
 * Deterministic offline parser for natural-language workout constraints
 * ("right shoulder pinches on overhead presses, only have 35 mins today").
 */
export function parseWorkoutConstraintNote(
  note: string,
  currentExercise?: string,
): ParseWorkoutConstraintsResponse {
  const lower = note.toLowerCase();
  const injuries: WorkoutInjury[] = [];
  if (/\b(shoulder|rotator|impingement|overhead|delt)\b/i.test(lower)) injuries.push("shoulder_impingement");
  if (/\b(knee|patella|acl|meniscus)\b/i.test(lower)) injuries.push("knee_pain");
  if (/\b(back|lumbar|spine|disc|sciatica)\b/i.test(lower)) injuries.push("lower_back_injury");
  if (/\b(wrist|elbow|forearm|tendon)\b/i.test(lower)) injuries.push("wrist_elbow_pain");

  const minMatch = /\b(\d{2,3})\s*(?:min|mins|minutes?)\b/i.exec(lower);
  const sessionMinutes = minMatch ? clampInt(Number(minMatch[1]), 20, 120, 45) : undefined;

  const mentioned =
    (currentExercise
      ? EXERCISE_LIBRARY.find((e) => e.id === currentExercise || e.name.toLowerCase() === currentExercise.toLowerCase())
      : undefined) ??
    EXERCISE_LIBRARY.find((e) => lower.includes(e.name.toLowerCase())) ??
    (/\boverhead\s+press/i.test(lower) ? EXERCISE_LIBRARY.find((e) => e.id === "ex-ohp") : undefined) ??
    (/\bback\s+squat|\bsquat/i.test(lower) ? EXERCISE_LIBRARY.find((e) => e.id === "ex-squat") : undefined) ??
    (/\bdeadlift/i.test(lower) ? EXERCISE_LIBRARY.find((e) => e.id === "ex-deadlift") : undefined) ??
    (/\bbench\s+press/i.test(lower) ? EXERCISE_LIBRARY.find((e) => e.id === "ex-bench-press") : undefined);

  const formCues: string[] = [];
  let swapExercise: string | undefined;
  if (mentioned) {
    formCues.push(mentioned.cue);
    if (injuries.length > 0 && !isExerciseSafeForInjuries(mentioned, injuries)) {
      const safeSub = EXERCISE_LIBRARY.find(
        (c) => c.id !== mentioned.id && c.pattern === mentioned.pattern && isExerciseSafeForInjuries(c, injuries),
      );
      if (safeSub) {
        swapExercise = safeSub.name;
        formCues.push(`Safe swap: ${safeSub.name} — ${safeSub.cue}`);
      } else {
        const fallbackPatterns = INJURY_PATTERN_FALLBACK[mentioned.pattern] ?? [];
        const alt = EXERCISE_LIBRARY.find(
          (c) => fallbackPatterns.includes(c.pattern) && isExerciseSafeForInjuries(c, injuries),
        );
        if (alt) {
          swapExercise = alt.name;
          formCues.push(`Safe swap: ${alt.name} — ${alt.cue}`);
        }
      }
    }
  }
  if (formCues.length === 0) {
    formCues.push("Keep 1-2 reps in reserve with controlled 2-second lowering; stop if sharp joint pain occurs.");
  }

  const summaryParts: string[] = [];
  if (injuries.length > 0) summaryParts.push(`Joint filters: ${injuries.join(", ")}`);
  if (sessionMinutes !== undefined) summaryParts.push(`Session cap: ${sessionMinutes} min`);
  if (swapExercise) summaryParts.push(`Suggested swap: ${swapExercise}`);
  return {
    injuries,
    ...(sessionMinutes !== undefined ? { sessionMinutes } : {}),
    ...(swapExercise ? { swapExercise } : {}),
    formCues,
    summary: summaryParts.length > 0 ? summaryParts.join(" · ") : "No workout constraint changes detected.",
    generatedByModel: false,
  };
}
