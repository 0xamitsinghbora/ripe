/**
 * Session time fitting, weekly volume balancing, push/pull symmetry, and
 * hard-rule validation for the rules-based workout engine.
 */
import {
  MAJOR_MUSCLES,
  isExerciseSafeForInjuries,
  type LibraryExercise,
  type Level,
  type Muscle,
} from "../../../../shared/planning/exerciseLibrary";
import {
  CHANGEOVER_SECONDS,
  LEVEL_RANK,
  MAX_BEGINNER_SETS,
  MAX_SETS,
  MIN_SETS,
  PROTECTED_SLOTS,
  WARM_UP_SECONDS,
  findLastIndex,
  type DayTemplate,
  type NormalizedWorkoutRequest,
  type Prescription,
} from "./workoutEngineTemplates";
import { eligibleExercises, isF3Hinge } from "./workoutEngine";

export type Slot = { ex: LibraryExercise; sets: number; rx: Prescription; slotIndex: number };
export type Day = { template: DayTemplate; slots: Slot[] };

/** Weekly direct-set targets per muscle group, by level. */
export const VOLUME_TARGETS: Record<Level, [min: number, max: number]> = {
  beginner: [6, 12],
  intermediate: [10, 18],
  advanced: [12, 20],
};

export function volumeFloor(level: Level, days: number): number {
  const [min] = VOLUME_TARGETS[level];
  return days === 1 ? Math.round(min * 0.5) : days === 2 ? Math.round(min * 0.65) : min;
}

export function sessionSeconds(day: Day): number {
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
export function fitToTime(day: Day, budgetSeconds: number): void {
  const droppable = (_s: Slot, i: number) => i >= PROTECTED_SLOTS && day.slots.length > PROTECTED_SLOTS;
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
export function canAddSet(
  day: Day,
  slot: Slot,
  totals: Record<Muscle, number>,
  max: number,
  budgetSeconds: number,
  maxSets = MAX_SETS,
): boolean {
  if (slot.sets >= maxSets) return false;
  if (sessionSeconds(day) + slot.rx.workSeconds + slot.rx.rest > budgetSeconds) return false;
  return MAJOR_MUSCLES.every((m) => {
    const gain = slot.ex.primary.includes(m) ? 1 : slot.ex.secondary.includes(m) ? 0.5 : 0;
    return gain === 0 || totals[m] + gain <= max;
  });
}

/** Removing sets from this exercise leaves every other major muscle it trains at or above the minimum. */
export function sparesOthers(slot: Slot, removed: number, totals: Record<Muscle, number>, min: number, max: number): boolean {
  return MAJOR_MUSCLES.every((m) => {
    const loss = slot.ex.primary.includes(m) ? removed : slot.ex.secondary.includes(m) ? removed * 0.5 : 0;
    return loss === 0 || totals[m] > max || totals[m] - loss >= min;
  });
}

/** Moves each major muscle toward its weekly target, isolation work first. */
export function balanceVolume(days: Day[], req: NormalizedWorkoutRequest): void {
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
    const maxSets = req.level === "beginner" ? MAX_BEGINNER_SETS : MAX_SETS;
    let added = false;
    for (const muscle of under) {
      const add = all()
        .filter(({ day, slot }) => slot.ex.primary.includes(muscle) && canAddSet(day, slot, totals, max, budget, maxSets))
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

/** Enforces a weekly push-to-pull set ratio of 1:1 to 1:1.2. */
export function balancePushPull(days: Day[], req: NormalizedWorkoutRequest): void {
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
      const maxSets = req.level === "beginner" ? MAX_BEGINNER_SETS : MAX_SETS;
      const addPull = all()
        .filter(({ day, slot }) => isPullExercise(slot.ex) && canAddSet(day, slot, totals, max + 2, budget, maxSets))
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
    const maxSets = req.level === "beginner" ? MAX_BEGINNER_SETS : MAX_SETS;
    const addPush = all()
      .filter(({ day, slot }) => isPushExercise(slot.ex) && canAddSet(day, slot, totals, max + 2, budget, maxSets))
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
      const maxSets = req.level === "beginner" ? MAX_BEGINNER_SETS : MAX_SETS;
      const roomLeft = days.some((d) =>
        d.slots.some((s) => s.ex.primary.includes(m) && canAddSet(d as Day, s as Slot, totals, max, budget, maxSets))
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

