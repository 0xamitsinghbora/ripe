/**
 * Rules-based workout engine: builds a personalised weekly plan from the
 * user's level, goal, focus, training days, equipment and session length,
 * with no model. The same request (and variant) always gives the same plan.
 * See .scratch/deterministic-plans/spec.md §D3.
 */
import { WORKOUT_INJURIES, type WorkoutInjury } from "../domain";
import type { ParseWorkoutConstraintsResponse, WorkoutPlanRequest } from "../api";
import type { WorkoutDay, WorkoutExercise, WorkoutPlan } from "../plans";
import {
  ALL_EQUIPMENT,
  EXERCISE_LIBRARY,
  FIRST_STEPS,
  NEEDS_PUSH_UP_STRENGTH,
  MAJOR_MUSCLES,
  isExerciseSafeForInjuries,
  type Equipment,
  type LibraryExercise,
  type Level,
  type Muscle,
  type Pattern,
} from "./exerciseLibrary";
import { hash32, mulberry32, stableStringify, weightedPick, type Rng } from "./random";

/** Bump whenever the output for the same input changes on purpose. */
export const WORKOUT_ENGINE_VERSION = 1;

const MAX_ATTEMPTS = 8;
const WARM_UP_SECONDS = 5 * 60;
const CHANGEOVER_SECONDS = 60;
const MIN_SETS = 2;
const MAX_SETS = 5;
const START_SETS = 3;
/** The first slots of a day are its main lifts: never dropped. */
const PROTECTED_SLOTS = 2;

// --- Request normalization -------------------------------------------------------

export type Bucket = "strength" | "hypertrophy" | "fitness" | "general";

export type NormalizedWorkoutRequest = {
  level: Level;
  days: number;
  bucket: Bucket;
  equipment: Equipment[];
  sessionMinutes: number;
  variant: number;
  /** Can't yet do a push-up: easier upper-body moves (see `FIRST_STEPS`). */
  firstSteps: boolean;
  /** Orthopedic limitations to exclude contraindicated exercises (ISS-087). */
  injuries: WorkoutInjury[];
  /** Senior mode (age >= 60): excludes high-impact plyo, prioritizes posture/grip/balance & 10m warmup (ISS-092). */
  seniorMode?: true;
  /** Ramzan mode: trims working set volume by ~25% for fasting recovery (ISS-092). */
  ramzanMode?: true;
};

const SENIOR_EXCLUDED_IDS = new Set([
  "burpee",
  "jumping-jacks",
  "pistol-squat",
  "jump-squat",
  "box-jump",
]);

function ageYearsAt(birthDate?: number): number | undefined {
  if (!birthDate || !Number.isFinite(birthDate)) return undefined;
  const now = new Date();
  const dob = new Date(birthDate);
  let age = now.getUTCFullYear() - dob.getUTCFullYear();
  const m = now.getUTCMonth() - dob.getUTCMonth();
  if (m < 0 || (m === 0 && now.getUTCDate() < dob.getUTCDate())) age--;
  return age;
}

/** The default when the request doesn't say: a commercial gym. */
const FULL_GYM: readonly Equipment[] = ["barbell", "dumbbell", "machine", "cable", "bodyweight"];

const LEVEL_RANK: Record<Level, number> = { beginner: 0, intermediate: 1, advanced: 2 };

export function normalizeWorkoutRequest(request: WorkoutPlanRequest = {}): NormalizedWorkoutRequest {
  const profile = request.profile;

  const experience = profile?.resistanceTrainingExperience;
  const level: Level = request.fitnessLevel ?? (experience && experience !== "none" ? experience : "beginner");

  const frequency = profile?.weeklyWorkouts;
  const rawDays = request.daysPerWeek ?? (frequency === "0-2" ? 2 : frequency === "6+" ? 6 : 4);
  const days = clampInt(rawDays, 1, 7, 4);

  const goal =
    request.goal ?? (profile?.goal === "lose" ? "fat_loss" : profile?.goal === "gain" ? "hypertrophy" : "general");
  const focus = request.focus ?? profile?.trainingFocus;
  // Fat loss sets the training style whatever the focus; otherwise the
  // chosen focus wins over the broad goal.
  const bucket: Bucket =
    goal === "fat_loss" ? "fitness" : focus ?? (goal === "strength" || goal === "hypertrophy" || goal === "fitness" ? goal : "general");

  const wanted = request.equipment && request.equipment.length > 0 ? request.equipment : FULL_GYM;
  // Bodyweight is always available.
  const equipment = ALL_EQUIPMENT.filter((e) => e === "bodyweight" || wanted.includes(e));

  const sessionMinutes = clampInt(request.sessionMinutes ?? 50, 20, 120, 50);
  const variant = clampInt(request.variant ?? 0, 0, 1_000_000, 0);

  // Only a beginner: someone who lifts but can't do a push-up uses weights.
  const firstSteps = profile?.pushups === 0 && level === "beginner";

  const rawInjuries = request.injuries ?? profile?.injuries ?? [];
  const injuries = WORKOUT_INJURIES.filter((inj) => rawInjuries.includes(inj));
  const age = ageYearsAt(profile?.birthDate);
  const seniorMode = request.seniorMode === true || (age !== undefined && age >= 60);
  const ramzanMode = request.ramzanMode === true || profile?.ramzanMode === true;

  return {
    level,
    days,
    bucket,
    equipment,
    sessionMinutes,
    variant,
    firstSteps,
    injuries,
    ...(seniorMode ? { seniorMode: true as const } : {}),
    ...(ramzanMode ? { ramzanMode: true as const } : {}),
  };
}

// --- Splits and day templates ------------------------------------------------

type DayTemplate = {
  /** Same key = same day type; a repeat picks different exercises. */
  key: string;
  label: string;
  focus: string;
  /** Pattern slots in order (compounds first); "a|b" alternates by copy. */
  slots: string[];
};

const FULL_A: DayTemplate = {
  key: "full_a",
  label: "Full Body A",
  focus: "Legs, Chest, Back & Shoulders",
  slots: ["squat", "h_push", "v_pull", "hinge", "iso_delt_side", "iso_triceps", "core_anti_ext"],
};
/** The only session of the week, so it covers every major muscle directly. */
const FULL_SINGLE: DayTemplate = {
  key: "full",
  label: "Full Body",
  focus: "Legs, Chest, Back & Shoulders",
  slots: ["squat", "h_push", "v_pull", "hinge", "iso_delt_side", "core_anti_ext"],
};
const FULL_B: DayTemplate = {
  key: "full_b",
  label: "Full Body B",
  focus: "Posterior Chain, Back, Chest & Shoulders",
  slots: ["hinge", "h_pull", "h_push", "lunge", "v_push", "iso_delt_rear", "core_rot"],
};
const UPPER_A: DayTemplate = {
  key: "upper_a",
  label: "Upper A",
  focus: "Chest, Back, Shoulders & Arms",
  slots: ["h_push", "v_pull", "v_push", "h_pull", "iso_delt_side", "iso_biceps", "iso_triceps"],
};
const UPPER_B: DayTemplate = {
  key: "upper_b",
  label: "Upper B",
  focus: "Back, Chest, Rear Delts & Arms",
  slots: ["v_pull", "h_push", "h_pull", "v_push", "iso_delt_rear", "iso_triceps", "iso_biceps"],
};
const LOWER_A: DayTemplate = {
  key: "lower_a",
  label: "Lower A",
  focus: "Quads, Hamstrings, Glutes & Core",
  slots: ["squat", "hinge", "lunge", "iso_hams", "calves", "core_anti_ext"],
};
const LOWER_B: DayTemplate = {
  key: "lower_b",
  label: "Lower B",
  focus: "Hamstrings, Glutes, Quads & Core",
  slots: ["hinge", "squat", "iso_glutes", "iso_quads", "calves", "core_rot"],
};
const PUSH: DayTemplate = {
  key: "push",
  label: "Push",
  focus: "Chest, Shoulders & Triceps",
  slots: ["h_push", "v_push", "h_push", "iso_delt_side", "iso_chest", "iso_triceps"],
};
const PULL: DayTemplate = {
  key: "pull",
  label: "Pull",
  focus: "Back, Rear Delts & Biceps",
  slots: ["v_pull", "h_pull", "h_pull|v_pull", "iso_delt_rear", "iso_biceps", "iso_biceps"],
};
const LEGS: DayTemplate = {
  key: "legs",
  label: "Legs",
  focus: "Quads, Hamstrings, Glutes & Calves",
  slots: ["squat", "hinge", "lunge", "iso_quads", "iso_hams", "calves", "core_anti_ext"],
};
const CONDITIONING: DayTemplate = {
  key: "conditioning",
  label: "Conditioning & Core",
  focus: "Conditioning & Core",
  slots: ["conditioning", "conditioning", "core_anti_ext", "core_rot"],
};

const SPLIT_NAMES: Record<number, { beginner: string; other: string }> = {
  1: { beginner: "full body", other: "full body" },
  2: { beginner: "full body A/B", other: "full body A/B" },
  3: { beginner: "full body A/B/A", other: "upper / lower / full body" },
  4: { beginner: "upper / lower", other: "upper / lower" },
  5: { beginner: "upper / lower + full body", other: "push / pull / legs + upper / lower" },
  6: { beginner: "push / pull / legs ×2", other: "push / pull / legs ×2" },
  7: { beginner: "push / pull / legs ×2 + conditioning", other: "push / pull / legs ×2 + conditioning" },
};

export function splitFor(days: number, level: Level): DayTemplate[] {
  const beginner = level === "beginner";
  switch (days) {
    case 1:
      return [FULL_SINGLE];
    case 2:
      return [FULL_A, FULL_B];
    case 3:
      return beginner ? [FULL_A, FULL_B, FULL_A] : [UPPER_A, LOWER_A, FULL_A];
    case 4:
      return [UPPER_A, LOWER_A, UPPER_B, LOWER_B];
    case 5:
      return beginner ? [UPPER_A, LOWER_A, FULL_B, UPPER_B, LOWER_B] : [PUSH, PULL, LEGS, UPPER_B, LOWER_B];
    case 6:
      return [PUSH, PULL, LEGS, PUSH, PULL, LEGS];
    default:
      return [PUSH, PULL, LEGS, PUSH, PULL, LEGS, CONDITIONING];
  }
}

// --- Prescription --------------------------------------------------------------

type Prescription = { reps: string; rest: number; workSeconds: number };

const PRESCRIPTIONS: Record<Bucket, { compound: Prescription; isolation: Prescription; hold: string }> = {
  strength: { compound: { reps: "4-6", rest: 165, workSeconds: 25 }, isolation: { reps: "8-10", rest: 90, workSeconds: 35 }, hold: "20-30s" },
  hypertrophy: { compound: { reps: "6-10", rest: 120, workSeconds: 40 }, isolation: { reps: "10-15", rest: 70, workSeconds: 45 }, hold: "30-45s" },
  fitness: { compound: { reps: "10-12", rest: 75, workSeconds: 45 }, isolation: { reps: "12-15", rest: 45, workSeconds: 45 }, hold: "40-60s" },
  general: { compound: { reps: "8-10", rest: 90, workSeconds: 35 }, isolation: { reps: "10-12", rest: 60, workSeconds: 40 }, hold: "30-45s" },
};

function prescribe(ex: LibraryExercise, bucket: Bucket): Prescription {
  const table = PRESCRIPTIONS[bucket];
  if (ex.pattern === "conditioning") {
    const work = bucket === "fitness" ? 40 : 30;
    return { reps: ex.repStyle === "seconds" ? `${work}s` : "10-12", rest: bucket === "fitness" ? 30 : 45, workSeconds: work };
  }
  const base = ex.compound ? table.compound : table.isolation;
  if (ex.repStyle === "seconds") {
    const top = Number(/(\d+)s$/.exec(table.hold)?.[1] ?? 45);
    return { reps: table.hold, rest: Math.min(base.rest, 60), workSeconds: top };
  }
  if (ex.repStyle === "per_side") return { ...base, reps: `${base.reps} / side`, workSeconds: base.workSeconds * 2 };
  return base;
}

// --- Plan building ---------------------------------------------------------------

type Slot = { ex: LibraryExercise; sets: number; rx: Prescription; slotIndex: number };
type Day = { template: DayTemplate; slots: Slot[] };

/** Weekly working sets per major muscle, by level. */
export const VOLUME_TARGETS: Record<Level, [min: number, max: number]> = {
  beginner: [8, 10],
  intermediate: [10, 14],
  advanced: [14, 20],
};

/**
 * The lowest weekly volume a plan must reach. Fewer training days can't fit
 * the full target into the session time, so the floor scales with days.
 */
export function volumeFloor(level: Level, days: number): number {
  const base = VOLUME_TARGETS[level][0] - 2;
  if (days >= 3) return base;
  return Math.ceil((base * days) / 3);
}

function isF3Hinge(ex: LibraryExercise): boolean {
  return ex.pattern === "hinge" && ex.fatigue === 3;
}

const INJURY_PATTERN_FALLBACK: Partial<Record<Pattern, Pattern[]>> = {
  squat: ["iso_quads", "iso_glutes"],
  lunge: ["iso_glutes", "iso_quads"],
  hinge: ["iso_hams", "iso_glutes"],
  v_push: ["iso_delt_side", "iso_delt_rear"],
  h_push: ["iso_chest", "iso_triceps"],
  v_pull: ["h_pull", "iso_delt_rear"],
  h_pull: ["v_pull", "iso_delt_rear"],
};

function eligibleExercises(req: NormalizedWorkoutRequest, allowFirstStepsFallback = false): LibraryExercise[] {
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

function sessionSeconds(day: Day): number {
  return day.slots.reduce(
    (total, s) => total + s.sets * (s.rx.workSeconds + s.rx.rest) + CHANGEOVER_SECONDS,
    WARM_UP_SECONDS
  );
}

export function isPushExercise(ex: LibraryExercise): boolean {
  return ex.pattern === "h_push" || ex.pattern === "v_push" || ex.pattern === "iso_chest";
}

export function isPullExercise(ex: LibraryExercise): boolean {
  return ex.pattern === "h_pull" || ex.pattern === "v_pull" || ex.pattern === "iso_delt_rear";
}

export function pushPullSets(days: { slots: { ex: LibraryExercise; sets: number }[] }[]): { push: number; pull: number } {
  let push = 0;
  let pull = 0;
  for (const day of days) {
    for (const s of day.slots) {
      if (isPushExercise(s.ex)) push += s.sets;
      else if (isPullExercise(s.ex)) pull += s.sets;
    }
  }
  return { push, pull };
}

export function isPushPullBalanced({ push, pull }: { push: number; pull: number }): boolean {
  if (push === 0) return true;
  return pull >= push && pull <= Math.floor(push * 1.2);
}

/** Drops isolation work, then sets, then late compounds until the day fits. */
function fitToTime(day: Day, budgetSeconds: number): void {
  const droppable = (s: Slot, i: number) => i >= PROTECTED_SLOTS && day.slots.length > PROTECTED_SLOTS;
  const keepsPullCover = (s: Slot) => {
    if (!isPullExercise(s.ex)) return true;
    const remainingPulls = day.slots.filter((x) => x !== s && isPullExercise(x.ex)).length;
    const pushCount = day.slots.filter((x) => x !== s && isPushExercise(x.ex)).length;
    return remainingPulls >= pushCount;
  };
  const keepsPrimaryMajor = (s: Slot) =>
    !s.ex.primary.some(
      (m) =>
        MAJOR_MUSCLES.includes(m) &&
        !day.slots.some((x) => x !== s && x.ex.primary.includes(m))
    );
  while (sessionSeconds(day) > budgetSeconds) {
    const isoIndex = findLastIndex(day.slots, (s, i) => droppable(s, i) && !s.ex.compound && keepsPullCover(s) && keepsPrimaryMajor(s));
    if (isoIndex >= 0) {
      day.slots.splice(isoIndex, 1);
      continue;
    }
    const maxSetsSlot = day.slots
      .map((s, idx) => ({ s, idx }))
      .filter(({ s }) => s.sets > MIN_SETS)
      .sort((a, b) => b.s.sets - a.s.sets || b.idx - a.idx)
      .at(0);
    if (maxSetsSlot) {
      maxSetsSlot.s.sets--;
      continue;
    }
    const anyIsoIndex = findLastIndex(day.slots, (s, i) => droppable(s, i) && !s.ex.compound && keepsPullCover(s));
    if (anyIsoIndex >= 0) {
      day.slots.splice(anyIsoIndex, 1);
      continue;
    }
    const compoundIndex = findLastIndex(day.slots, (s, i) => droppable(s, i) && keepsPullCover(s));
    if (compoundIndex >= 0) {
      day.slots.splice(compoundIndex, 1);
      continue;
    }
    const anyCompound = findLastIndex(day.slots, droppable);
    if (anyCompound >= 0) {
      day.slots.splice(anyCompound, 1);
      continue;
    }
    break;
  }
}

export function weeklySets(days: { slots: { ex: LibraryExercise; sets: number }[] }[]): Record<Muscle, number> {
  const totals = { chest: 0, back: 0, shoulders: 0, quads: 0, hamstrings: 0, glutes: 0, biceps: 0, triceps: 0, calves: 0, core: 0 };
  for (const day of days) {
    for (const s of day.slots) {
      for (const m of s.ex.primary) totals[m] += s.sets;
      for (const m of s.ex.secondary) totals[m] += s.sets * 0.5;
    }
  }
  return totals;
}

/** Room for one more set: under the set cap, inside the session time, and no major muscle pushed past its maximum. */
function canAddSet(day: Day, slot: Slot, totals: Record<Muscle, number>, max: number, budgetSeconds: number): boolean {
  if (slot.sets >= MAX_SETS) return false;
  if (sessionSeconds(day) + slot.rx.workSeconds + slot.rx.rest > budgetSeconds) return false;
  return MAJOR_MUSCLES.every((m) => {
    const gain = slot.ex.primary.includes(m) ? 1 : slot.ex.secondary.includes(m) ? 0.5 : 0;
    return gain === 0 || totals[m] + gain <= max;
  });
}

/** Removing sets from this exercise leaves every other major muscle it trains at or above the minimum. */
function sparesOthers(slot: Slot, removed: number, totals: Record<Muscle, number>, min: number, max: number): boolean {
  return MAJOR_MUSCLES.every((m) => {
    const loss = slot.ex.primary.includes(m) ? removed : slot.ex.secondary.includes(m) ? removed * 0.5 : 0;
    return loss === 0 || totals[m] > max || totals[m] - loss >= min;
  });
}

/** Moves each major muscle toward its weekly target, isolation work first. */
function balanceVolume(days: Day[], req: NormalizedWorkoutRequest): void {
  const [min, max] = VOLUME_TARGETS[req.level];
  const budget = req.sessionMinutes * 60;
  const all = () => days.flatMap((day) => day.slots.map((slot) => ({ day, slot })));
  // Isolation first, later in the week first: steady, predictable order.
  const order = (a: { slot: Slot }, b: { slot: Slot }) => Number(a.slot.ex.compound) - Number(b.slot.ex.compound);

  for (let step = 0; step < 300; step++) {
    const totals = weeklySets(days);

    // Removing sets must not starve another major muscle the exercise trains.
    const spares = (slot: Slot, removed: number) => sparesOthers(slot, removed, totals, min, max);

    const overs = MAJOR_MUSCLES.filter((m) => totals[m] > max).sort((a, b) => totals[b] - totals[a]);
    let trimmed = false;
    for (const over of overs) {
      const cut = all()
        .filter(({ slot }) => slot.ex.primary.includes(over) && slot.sets > MIN_SETS && spares(slot, 1))
        .sort((a, b) => order(a, b) || b.slot.sets - a.slot.sets)
        .at(0);
      if (cut) {
        cut.slot.sets--;
        trimmed = true;
        break;
      }
      // Every set is at the minimum: drop a whole unprotected exercise.
      const drop = all()
        .filter(
          ({ day, slot }) =>
            slot.ex.primary.includes(over) && day.slots.indexOf(slot) >= PROTECTED_SLOTS && spares(slot, slot.sets)
        )
        .sort(order)
        .at(0);
      if (drop) {
        drop.day.slots.splice(drop.day.slots.indexOf(drop.slot), 1);
        trimmed = true;
        break;
      }
    }
    if (trimmed) continue;

    const under = MAJOR_MUSCLES.filter((m) => totals[m] < min).sort((a, b) => totals[a] - totals[b]);
    let added = false;
    for (const muscle of under) {
      const add = all()
        .filter(({ day, slot }) => slot.ex.primary.includes(muscle) && canAddSet(day, slot, totals, max, budget))
        .sort((a, b) => order(a, b) || a.slot.sets - b.slot.sets).at(0);
      if (add) {
        add.slot.sets++;
        added = true;
        break;
      }
    }
    if (!added) break;
  }
}

/** Enforces a weekly push-to-pull set ratio of 1:1 to 1:1.2 (ISS-087). */
function balancePushPull(days: Day[], req: NormalizedWorkoutRequest): void {
  const [, max] = VOLUME_TARGETS[req.level];
  const floor = volumeFloor(req.level, req.days);
  const budget = req.sessionMinutes * 60;
  const all = () => days.flatMap((day) => day.slots.map((slot) => ({ day, slot })));
  const isoFirst = (a: { slot: Slot }, b: { slot: Slot }) => Number(a.slot.ex.compound) - Number(b.slot.ex.compound);
  const headroom = (slot: Slot, totals: Record<Muscle, number>) =>
    Math.min(...slot.ex.primary.map((m) => totals[m] - floor));

  for (let step = 0; step < 60; step++) {
    const ratio = pushPullSets(days);
    if (isPushPullBalanced(ratio)) break;
    const totals = weeklySets(days);
    const spares = (slot: Slot, removed: number) => sparesOthers(slot, removed, totals, floor, max + 2);

    if (ratio.pull < ratio.push) {
      const addPull = all()
        .filter(({ day, slot }) => isPullExercise(slot.ex) && canAddSet(day, slot, totals, max + 2, budget))
        .sort((a, b) => a.slot.sets - b.slot.sets || isoFirst(b, a))
        .at(0);
      if (addPull) {
        addPull.slot.sets++;
        continue;
      }
      const cutPush = all()
        .filter(({ slot }) => isPushExercise(slot.ex) && slot.sets > MIN_SETS && spares(slot, 1))
        .sort((a, b) => headroom(b.slot, totals) - headroom(a.slot, totals) || isoFirst(a, b) || b.slot.sets - a.slot.sets)
        .at(0);
      if (cutPush) {
        cutPush.slot.sets--;
        continue;
      }
      const dropPush = all()
        .filter(({ day, slot }) => isPushExercise(slot.ex) && day.slots.indexOf(slot) >= PROTECTED_SLOTS && spares(slot, slot.sets))
        .sort(isoFirst)
        .at(0);
      if (dropPush) {
        dropPush.day.slots.splice(dropPush.day.slots.indexOf(dropPush.slot), 1);
        continue;
      }
      const forceCutPush = all()
        .filter(({ slot }) => isPushExercise(slot.ex) && slot.sets > MIN_SETS)
        .sort((a, b) => headroom(b.slot, totals) - headroom(a.slot, totals) || isoFirst(a, b) || b.slot.sets - a.slot.sets)
        .at(0);
      if (forceCutPush) {
        forceCutPush.slot.sets--;
        continue;
      }
      break;
    }

    // pull > Math.floor(push * 1.2)
    const addPush = all()
      .filter(({ day, slot }) => isPushExercise(slot.ex) && canAddSet(day, slot, totals, max + 2, budget))
      .sort((a, b) => a.slot.sets - b.slot.sets || isoFirst(b, a))
      .at(0);
    if (addPush) {
      addPush.slot.sets++;
      continue;
    }
    const cutPull = all()
      .filter(({ slot }) => isPullExercise(slot.ex) && slot.sets > MIN_SETS && spares(slot, 1))
      .sort((a, b) => headroom(b.slot, totals) - headroom(a.slot, totals) || isoFirst(a, b) || b.slot.sets - a.slot.sets)
      .at(0);
    if (cutPull) {
      cutPull.slot.sets--;
      continue;
    }
    const dropPull = all()
      .filter(({ day, slot }) => isPullExercise(slot.ex) && day.slots.indexOf(slot) >= PROTECTED_SLOTS && spares(slot, slot.sets))
      .sort(isoFirst)
      .at(0);
    if (dropPull) {
      dropPull.day.slots.splice(dropPull.day.slots.indexOf(dropPull.slot), 1);
      continue;
    }
    const forceCutPull = all()
      .filter(({ slot }) => isPullExercise(slot.ex) && slot.sets > MIN_SETS)
      .sort((a, b) => headroom(b.slot, totals) - headroom(a.slot, totals) || isoFirst(a, b) || b.slot.sets - a.slot.sets)
      .at(0);
    if (forceCutPull) {
      forceCutPull.slot.sets--;
      continue;
    }
    break;
  }
}

// --- Validation --------------------------------------------------------------------

export type WorkoutViolation = string;

export function validateWorkoutDays(
  days: { template: { key: string }; slots: { ex: LibraryExercise; sets: number; rx: Prescription }[] }[],
  req: NormalizedWorkoutRequest
): WorkoutViolation[] {
  const problems: WorkoutViolation[] = [];
  const [, max] = VOLUME_TARGETS[req.level];
  const floor = volumeFloor(req.level, req.days);
  const totals = weeklySets(days);
  const trainingDays = days.filter((d) => d.template.key !== "conditioning").length;
  const minFrequency = trainingDays >= 3 ? 2 : 1;

  const available = eligibleExercises(req, true);
  const budget = req.sessionMinutes * 60;
  for (const m of MAJOR_MUSCLES) {
    const hasSafeSource = available.some((ex) => ex.primary.includes(m));
    if (!hasSafeSource) continue;
    const frequency = days.filter((d) => d.slots.some((s) => s.ex.primary.includes(m) || s.ex.secondary.includes(m))).length;
    if (frequency < minFrequency) problems.push(`${m} trained ${frequency}x a week (needs ${minFrequency}x)`);
    if (totals[m] < MIN_SETS * minFrequency) problems.push(`${m} gets ${totals[m]} weekly sets (hard floor ${MIN_SETS * minFrequency})`);
    // Below the level's floor is fine only when the sessions are full: no
    // exercise for the muscle has room for another set.
    if (totals[m] < floor) {
      const roomLeft = days.some((d) =>
        d.slots.some((s) => s.ex.primary.includes(m) && canAddSet(d as Day, s as Slot, totals, max, budget))
      );
      if (roomLeft) problems.push(`${m} gets ${totals[m]} weekly sets (floor ${floor}) with session time to spare`);
    }
    // Over the maximum is tolerated only when no set could come off without
    // starving another muscle (glutes ride along on every lunge and hinge).
    const [min] = VOLUME_TARGETS[req.level];
    const cuttable = days.some((d) =>
      d.slots.some((s) => s.ex.primary.includes(m) && s.sets > MIN_SETS && sparesOthers(s as Slot, 1, totals, min, max))
    );
    if (totals[m] > max + 5 || (totals[m] > max + 2 && cuttable)) {
      problems.push(`${m} gets ${totals[m]} weekly sets (max ${max + 2})`);
    }
  }

  const ratio = pushPullSets(days);
  if (!isPushPullBalanced(ratio)) {
    problems.push(`push-to-pull ratio ${ratio.push}:${ratio.pull} outside 1:1–1:1.2`);
  }

  days.forEach((day, i) => {
    const next = days.at((i + 1) % days.length);
    const wraps = i === days.length - 1;
    if (next && next !== day && !(wraps && days.length < 7)) {
      if (day.slots.some((s) => isF3Hinge(s.ex)) && next.slots.some((s) => isF3Hinge(s.ex))) {
        problems.push(`heavy hinge on consecutive days ${i + 1} and ${((i + 1) % days.length) + 1}`);
      }
    }
    const seconds = sessionSeconds(day as Day);
    if (seconds > req.sessionMinutes * 60) problems.push(`day ${i + 1} takes ${Math.round(seconds / 60)} min`);
    for (const s of day.slots) {
      if (!s.ex.equipment.every((e) => req.equipment.includes(e))) problems.push(`${s.ex.name} needs missing equipment`);
      if (!isExerciseSafeForInjuries(s.ex, req.injuries)) problems.push(`${s.ex.name} conflicts with user injuries`);
      if (LEVEL_RANK[s.ex.minLevel] > LEVEL_RANK[req.level]) problems.push(`${s.ex.name} is above ${req.level} level`);
      if (s.sets < MIN_SETS || s.sets > MAX_SETS) problems.push(`${s.ex.name} has ${s.sets} sets`);
    }
  });
  return problems;
}

/**
 * Deterministic offline parser for natural-language workout constraints
 * ("right shoulder pinches on overhead presses, only have 35 mins today") (ISS-098).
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

/**
 * Injury- and equipment-safe substitutes for an exercise (ISS-087 / ISS-088).
 * Prefers the same movement pattern, then exercises sharing the primary muscle.
 */
export function suggestWorkoutSubstitutes(exerciseIdOrName: string, request: WorkoutPlanRequest = {}): LibraryExercise[] {
  const req = normalizeWorkoutRequest(request);
  const current = EXERCISE_LIBRARY.find((ex) => ex.id === exerciseIdOrName || ex.name === exerciseIdOrName);
  const primary = current?.primary[0];
  const pool = eligibleExercises(req, req.injuries.length > 0);
  const samePattern = current ? pool.filter((ex) => ex.id !== current.id && ex.pattern === current.pattern) : [];
  const sameMuscle =
    current && primary
      ? pool.filter((ex) => ex.id !== current.id && ex.pattern !== current.pattern && ex.primary.includes(primary))
      : [];
  return [...samePattern, ...sameMuscle];
}

// --- Entry point ---------------------------------------------------------------

export type WorkoutEngineResult = { plan: WorkoutPlan; violations: WorkoutViolation[] };

/** Builds days for one sub-seed: fill slots, fit the time, balance volume. */
export function buildWorkoutDays(req: NormalizedWorkoutRequest, attempt: number): Day[] {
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

  // Ramzan fasting recovery trim: reduce working set volume by ~25% (20-30% target) cleanly (ISS-092).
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

// --- Helpers -------------------------------------------------------------------

function findLastIndex<T>(items: T[], predicate: (item: T, index: number) => boolean): number {
  for (let i = items.length - 1; i >= 0; i--) if (predicate(items[i], i)) return i;
  return -1;
}

function clampInt(value: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, Math.round(value)));
}
