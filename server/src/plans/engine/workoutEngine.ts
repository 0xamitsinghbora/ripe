/**
 * Rules-based workout engine: builds a personalised weekly plan from the
 * user's level, goal, focus, training days, equipment and session length,
 * with no model. The same request (and variant) always gives the same plan.
 */
import type { WorkoutPlanRequest } from "../../../../shared/api";
import type { WorkoutDay, WorkoutExercise, WorkoutPlan } from "../../../../shared/plans";
import { INJURY_PATTERN_FALLBACK } from "../../../../shared/planning/constraintParsers";
import {
  EXERCISE_LIBRARY,
  FIRST_STEPS,
  MAJOR_MUSCLES,
  NEEDS_PUSH_UP_STRENGTH,
  isExerciseSafeForInjuries,
  type LibraryExercise,
  type Pattern,
} from "../../../../shared/planning/exerciseLibrary";
import { hash32, mulberry32, stableStringify, weightedPick, type Rng } from "../../../../shared/planning/random";
import {
  LEVEL_RANK,
  MAX_ATTEMPTS,
  MIN_SETS,
  PROTECTED_SLOTS,
  SENIOR_EXCLUDED_IDS,
  SPLIT_NAMES,
  START_SETS,
  WORKOUT_ENGINE_VERSION,
  normalizeWorkoutRequest,
  prescribe,
  splitFor,
  type Bucket,
  type NormalizedWorkoutRequest,
} from "./workoutEngineTemplates";
import {
  balancePushPull,
  balanceVolume,
  fitToTime,
  validateWorkoutDays,
  weeklySets,
  type Day,
  type Slot,
  type WorkoutViolation,
} from "./workoutEngineBalance";

export { normalizeWorkoutRequest, trainingWeekdays } from "./workoutEngineTemplates";
export { isPushPullBalanced, pushPullSets, type WorkoutViolation } from "./workoutEngineBalance";

export function isF3Hinge(ex: LibraryExercise): boolean {
  return ex.pattern === "hinge" && ex.fatigue === 3;
}

export function eligibleExercises(req: NormalizedWorkoutRequest, allowFirstStepsFallback = false): LibraryExercise[] {
  return EXERCISE_LIBRARY.filter(
    (ex) =>
      LEVEL_RANK[ex.minLevel] <= LEVEL_RANK[req.level] &&
      ex.equipment.every((e) => req.equipment.includes(e)) &&
      isExerciseSafeForInjuries(ex, req.injuries) &&
      (!req.seniorMode || (!SENIOR_EXCLUDED_IDS.has(ex.id) && !ex.jointStressTags.includes("high_impact"))) &&
      (allowFirstStepsFallback || (req.firstSteps ? !NEEDS_PUSH_UP_STRENGTH.has(ex.id) : !FIRST_STEPS.has(ex.id)))
  );
}

function fillDays(req: NormalizedWorkoutRequest, rng: Rng): Day[] {
  const templates = splitFor(req.days, req.level);
  const available = eligibleExercises(req, false);
  const withRegressions = eligibleExercises(req, true);
  const usedThisWeek = new Map<string, number>();
  // Day key -> slot index -> exercise ids used by earlier copies.
  const usedByDayType = new Map<string, Map<number, Set<string>>>();
  const copies = new Map<string, number>();

  const days: Day[] = [];
  templates.forEach((template, dayIndex) => {
    const copy = copies.get(template.key) ?? 0;
    copies.set(template.key, copy + 1);
    const prevHadF3Hinge = days[dayIndex - 1]?.slots.some((s) => isF3Hinge(s.ex)) ?? false;
    const typeUse = usedByDayType.get(template.key) ?? new Map<number, Set<string>>();
    usedByDayType.set(template.key, typeUse);

    const usedToday = new Set<string>();
    const slots: Slot[] = [];
    template.slots.forEach((slotSpec, slotIndex) => {
      const options = slotSpec.split("|") as Pattern[];
      const pattern = options[copy % options.length];
      const earlierCopies = typeUse.get(slotIndex) ?? new Set<string>();

      const pickForPattern = (pool: LibraryExercise[], pat: Pattern) =>
        pool.filter((ex) => ex.pattern === pat && !usedToday.has(ex.id) && !(prevHadF3Hinge && isF3Hinge(ex)));

      let candidates = pickForPattern(available, pattern);
      if (candidates.length === 0 && req.injuries.length > 0) {
        candidates = pickForPattern(withRegressions, pattern);
      }
      if (candidates.length === 0 && req.injuries.length > 0) {
        for (const fallback of INJURY_PATTERN_FALLBACK[pattern] ?? []) {
          candidates = pickForPattern(available, fallback);
          if (candidates.length === 0) candidates = pickForPattern(withRegressions, fallback);
          if (candidates.length > 0) break;
        }
      }
      if (candidates.length === 0) return;

      const scored = candidates
        .map((ex) => ({ ex, score: scoreExercise(ex, slotIndex, req, usedThisWeek, earlierCopies) }))
        .sort((a, b) => b.score - a.score || a.ex.id.localeCompare(b.ex.id));
      const top = scored.slice(0, 3);
      const pick = weightedPick(
        rng,
        top.map((t) => t.ex),
        [0.5, 0.3, 0.2].slice(0, top.length)
      );

      usedToday.add(pick.id);
      usedThisWeek.set(pick.id, (usedThisWeek.get(pick.id) ?? 0) + 1);
      earlierCopies.add(pick.id);
      typeUse.set(slotIndex, earlierCopies);
      slots.push({ ex: pick, sets: START_SETS, rx: prescribe(pick, req.bucket), slotIndex });
    });
    days.push({ template, slots });
  });
  return days;
}

function scoreExercise(
  ex: LibraryExercise,
  slotIndex: number,
  req: NormalizedWorkoutRequest,
  usedThisWeek: Map<string, number>,
  earlierCopies: Set<string>
): number {
  let score = 0;
  if (slotIndex < PROTECTED_SLOTS && ex.compound) score += 2;
  // Repeated day types and the rest of the week get different exercises.
  if (earlierCopies.has(ex.id)) score -= 8;
  score -= 3 * (usedThisWeek.get(ex.id) ?? 0);

  const freeWeight = ex.equipment.some((e) => e === "barbell" || e === "dumbbell" || e === "kettlebell");
  const onlyBodyweight = ex.equipment.every((e) => e === "bodyweight");

  if (req.level === "beginner") score -= 0.8 * (ex.fatigue - 1);
  if (req.level === "advanced" && ex.compound) score += 0.3 * ex.fatigue;

  switch (req.bucket) {
    case "strength":
      if (ex.compound && ex.equipment.includes("barbell")) score += 1.5;
      break;
    case "hypertrophy":
      if (!ex.compound && (ex.equipment.includes("cable") || ex.equipment.includes("machine"))) score += 0.7;
      if (ex.compound && freeWeight) score += 0.4;
      break;
    case "fitness":
      score -= 0.5 * (ex.fatigue - 1);
      if (freeWeight || onlyBodyweight) score += 0.5;
      break;
    case "general":
      if (freeWeight) score += 0.3;
      break;
  }
  // Bands are the travel option: only favoured when nothing heavier is around.
  const hasLoads = req.equipment.some((e) => e !== "bodyweight" && e !== "band");
  if (hasLoads && ex.equipment.includes("band")) score -= 1;
  // With equipment on hand, prefer loadable variants over bodyweight ones.
  if (onlyBodyweight && req.equipment.length > 1 && ex.pattern !== "conditioning" && !ex.pattern.startsWith("core")) {
    score -= 1.5;
  }
  return score;
}


// --- Entry point ---------------------------------------------------------------

type WorkoutEngineResult = { plan: WorkoutPlan; violations: WorkoutViolation[] };

/** Builds days for one sub-seed: fill slots, fit the time, balance volume. */
function buildWorkoutDays(req: NormalizedWorkoutRequest, attempt: number): Day[] {
  const seed = hash32(`${stableStringify(req)}:${WORKOUT_ENGINE_VERSION}:${attempt}`);
  const days = fillDays(req, mulberry32(seed));
  const budget = req.sessionMinutes * 60;
  for (const day of days) fitToTime(day, budget);
  for (let pass = 0; pass < 2; pass++) {
    balanceVolume(days, req);
    for (const day of days) fitToTime(day, budget);
    balancePushPull(days, req);
  }
  return days;
}

export function generateRulesWorkoutPlan(request: WorkoutPlanRequest = {}): WorkoutEngineResult {
  const req = normalizeWorkoutRequest(request);

  let best: { days: Day[]; violations: WorkoutViolation[] } | null = null;
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const days = buildWorkoutDays(req, attempt);
    const violations = validateWorkoutDays(days, req);
    if (!best || violations.length < best.violations.length) best = { days, violations };
    if (violations.length === 0) break;
  }
  if (!best) throw new Error("generateRulesWorkoutPlan: no attempt ran");
  const { days, violations } = best;

  // Ramzan fasting recovery trim: reduce working set volume by ~25% (20-30% target) cleanly.
  const volumeScale = req.ramzanMode ? 0.75 : 1;
  const scaledDays =
    volumeScale < 1
      ? days.map((d) => ({
          ...d,
          slots: d.slots.map((s) => ({ ...s, sets: Math.max(MIN_SETS, Math.round(s.sets * volumeScale)) })),
        }))
      : days;

  const workoutDays: WorkoutDay[] = scaledDays.map((day, i) => ({
    name: `Day ${i + 1} — ${day.template.label}`,
    focus: day.template.focus,
    exercises: day.slots.map(
      (s): WorkoutExercise => ({
        name: s.ex.name,
        sets: s.sets,
        reps: s.rx.reps,
        restSeconds: s.rx.rest,
        notes: s.ex.cue,
        exerciseId: s.ex.id.startsWith("ex-") ? s.ex.id : undefined,
      })
    ),
  }));

  const extraNotes = [
    ...(req.seniorMode ? ["Include a 10-minute joint-friendly warm-up focusing on posture, grip, and controlled balance."] : []),
    ...(req.ramzanMode ? ["Ramzan mode: training volume trimmed ~25% for fasting recovery."] : []),
  ].join(" ");

  return {
    plan: {
      days: workoutDays,
      notes: extraNotes ? `${planNotes(req, scaledDays)} ${extraNotes}` : planNotes(req, scaledDays),
      ...(req.seniorMode ? { warmUpMinutes: 10 } : {}),
      ...(req.ramzanMode ? { ramzanVolumeScale: 0.75 } : {}),
      generator: { engine: "rules", version: WORKOUT_ENGINE_VERSION, variant: req.variant },
      ...(req.weekdays ? { weekdays: req.weekdays } : {}),
    },
    violations,
  };
}

const BUCKET_LABEL: Record<Bucket, string> = {
  strength: "strength",
  hypertrophy: "muscle growth",
  fitness: "conditioning and fat loss",
  general: "general fitness",
};

function planNotes(req: NormalizedWorkoutRequest, days: Day[]): string {
  const split = SPLIT_NAMES[req.days] ?? SPLIT_NAMES[7];
  const splitName = req.level === "beginner" ? split.beginner : split.other;
  const totals = weeklySets(days);
  const volume = MAJOR_MUSCLES.map((m) => `${m} ${totals[m]}`).join(", ");
  const kit = req.equipment.length === 1 ? "bodyweight only" : req.equipment.join(", ");
  const progression =
    req.equipment.length === 1
      ? "Add a rep each session; once every set reaches the top of the range, slow the lowering or move to a harder variation."
      : req.bucket === "strength"
        ? "Add weight when every set reaches the top of the rep range."
        : "Add a rep each session; add weight once every set reaches the top of the range.";
  const article = req.level === "beginner" ? "a" : "an";
  return (
    `Built for ${article} ${req.level} lifter training ${req.days} day${req.days === 1 ? "" : "s"} a week ` +
    `(${splitName}) with a ${BUCKET_LABEL[req.bucket]} focus, in sessions of up to ${req.sessionMinutes} minutes ` +
    `using ${kit}. Weekly sets: ${volume}. ${progression}`
  );
}

