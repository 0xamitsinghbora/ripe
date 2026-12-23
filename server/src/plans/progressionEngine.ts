/**
 * Deterministic Workout Double Progression & Automated Deload Engine.
 * Runs exclusively on the server; evaluates completed session history + RPE
 * to recommend load/rep jumps or trigger a recovery deload week (-40% sets, -10% load).
 */
import type { DeloadEvaluation, DoubleProgressionRecommendation, WorkoutProgressionSet } from "../../../shared/api";
import { KG_PER_LB, WEEK_MS } from "../../../shared/math";
import type { Muscle } from "../../../shared/planning/exerciseLibrary";

type ProgressionSessionInput = {
  dateMs: number;
  sets: readonly WorkoutProgressionSet[];
};

const LOWER_BODY_MUSCLES = new Set<Muscle>(["quads", "hamstrings", "glutes"]);

/** Parses target rep prescription like "8-10", "12", or "30-45s". */
function parseRepRange(repString: string): { min: number; max: number } {
  const cleaned = repString.trim().toLowerCase();
  const rangeMatch = /(\d+)\s*[-–]\s*(\d+)/.exec(cleaned);
  if (rangeMatch) {
    const a = Number(rangeMatch[1]);
    const b = Number(rangeMatch[2]);
    return { min: Math.min(a, b), max: Math.max(a, b) };
  }
  const singleMatch = /(\d+)/.exec(cleaned);
  if (singleMatch) {
    const v = Number(singleMatch[1]);
    return { min: Math.max(1, v - 2), max: v };
  }
  return { min: 8, max: 12 };
}

function roundToIncrement(kg: number, step: number): number {
  if (kg <= 0) return 0;
  return Math.round(kg / step) * step;
}

/**
 * Computes next-session load/rep target for one exercise using Double Progression:
 * - Condition A: >= 2 consecutive sessions hit >= R_max at avg RPE <= 8.5 -> bump weight (+5 lower / +2.5 upper / +1.5 iso), reset reps to R_min.
 * - Condition C: >= 2 consecutive sessions miss R_min on >= 2 sets OR hit RPE = 10 -> trim weight -7.5%.
 * - Condition B: working in [R_min, R_max - 1] with RPE <= 9.0 (or 1st session at R_max awaiting confirmation) -> +1 rep target.
 */
export function evaluateDoubleProgression(input: {
  compound: boolean;
  primary: readonly Muscle[];
  equipment?: string;
  unit?: "kg" | "lbs";
  targetRepRange: string;
  sessions: readonly ProgressionSessionInput[];
}): DoubleProgressionRecommendation {
  const { min: rMin, max: rMax } = parseRepRange(input.targetRepRange);
  const completedSessions = [...input.sessions]
    .map((s) => ({
      dateMs: s.dateMs,
      sets: s.sets.filter((st) => st.completed !== false && st.reps > 0 && st.type !== "warmup"),
    }))
    .filter((s) => s.sets.length > 0)
    .sort((a, b) => b.dateMs - a.dateMs);

  if (completedSessions.length === 0) {
    return {
      action: "hold",
      nextTargetWeightKg: 0,
      nextTargetReps: rMin,
      deltaKg: 0,
      reason: "Log your first working sets to calibrate load progression.",
    };
  }

  const latest = completedSessions[0];
  const prev = completedSessions.at(1);
  const latestWeight = Math.max(...latest.sets.map((s) => s.weightKg));
  const avgReps = Math.round(latest.sets.reduce((sum, s) => sum + s.reps, 0) / latest.sets.length);
  const isLowerCompound = input.compound && input.primary.some((m) => LOWER_BODY_MUSCLES.has(m));
  const isDumbbell = input.equipment?.toLowerCase().includes("dumbbell") === true;
  const isLbs = input.unit === "lbs";
  const weightStep = isLbs
    ? Math.round((isLowerCompound ? 10 : 5) * KG_PER_LB * 100) / 100
    : input.compound
      ? isLowerCompound
        ? 5
        : 2.5
      : isDumbbell && latestWeight < 10
        ? 1
        : 2.5;
  const roundStep = isLbs
    ? 5 * KG_PER_LB
    : input.compound || !(isDumbbell && latestWeight < 10)
      ? 2.5
      : 1;

  const sessionStats = (sets: readonly WorkoutProgressionSet[]) => {
    const rpes = sets.map((s) => s.rpe ?? 8);
    const avgRpe = rpes.reduce((a, b) => a + b, 0) / rpes.length;
    const hitMaxAll = sets.every((s) => s.reps >= rMax);
    const missedMinCount = sets.filter((s) => s.reps < rMin).length;
    const maxedOutRpe = sets.every((s) => (s.rpe ?? 8) >= 10);
    const inWorkingBand = sets.every((s) => s.reps >= rMin && s.reps < rMax);
    return { avgRpe, hitMaxAll, missedMinCount, maxedOutRpe, inWorkingBand };
  };

  const s1 = sessionStats(latest.sets);
  const s2 = prev !== undefined ? sessionStats(prev.sets) : null;

  // Condition A: Two consecutive sessions >= R_max and manageable RPE (<= 8.5)
  if (s2 && s1.hitMaxAll && s1.avgRpe <= 8.5 && s2.hitMaxAll && s2.avgRpe <= 8.5) {
    if (latestWeight === 0) {
      const nextReps = Math.max(rMax, avgReps) + 2;
      return {
        action: "increase_reps",
        nextTargetWeightKg: 0,
        nextTargetReps: nextReps,
        deltaKg: 0,
        reason: `Hit ${rMax}+ bodyweight reps at RPE ≤ 8.5 across 2 sessions: aim for ${nextReps} reps, slow the tempo, or move to a harder variation.`,
      };
    }
    if (!input.compound && latestWeight > 0 && weightStep / latestWeight > 0.25 && avgReps < 25) {
      const nextReps = Math.max(rMax, avgReps) + 2;
      return {
        action: "increase_reps",
        nextTargetWeightKg: latestWeight,
        nextTargetReps: nextReps,
        deltaKg: 0,
        reason: `Hit ${rMax}+ reps at RPE ≤ 8.5: at this light weight, add reps (aim for ${nextReps}) before stepping up ${weightStep} kg.`,
      };
    }
    const nextWeight = isLbs
      ? Math.round(((latestWeight + weightStep) / roundStep)) * Math.round(roundStep * 100) / 100
      : roundToIncrement(latestWeight + weightStep, roundStep);
    const deltaKg = Math.round((nextWeight - latestWeight) * 10) / 10;
    return {
      action: "increase_weight",
      nextTargetWeightKg: nextWeight,
      nextTargetReps: rMin,
      deltaKg,
      reason: `Hit ${rMax}+ reps at RPE ≤ 8.5 across 2 sessions: add ${deltaKg} kg and reset to ${rMin} reps.`,
    };
  }

  // Condition C: Sustained fatigue / missing R_min on >= 2 sets or RPE 10 twice -> trim 7.5%
  if (
    s2 &&
    (s1.missedMinCount >= 2 || s1.maxedOutRpe) &&
    (s2.missedMinCount >= 2 || s2.maxedOutRpe)
  ) {
    if (latestWeight === 0) {
      return {
        action: "hold",
        nextTargetWeightKg: 0,
        nextTargetReps: rMin,
        deltaKg: 0,
        reason: `Missed target rep floor or hit RPE 10 across 2 sessions: stay at ${rMin} clean reps or use an easier variation.`,
      };
    }
    const trimmed = roundToIncrement(latestWeight * 0.925, input.compound ? 2.5 : 1);
    const nextWeight = Math.max(0, trimmed < latestWeight ? trimmed : Math.max(0, latestWeight - weightStep));
    return {
      action: "trim_load",
      nextTargetWeightKg: nextWeight,
      nextTargetReps: rMin,
      deltaKg: Math.round((nextWeight - latestWeight) * 10) / 10,
      reason: "Missed target rep floor or hit RPE 10 across 2 sessions: trim load ~7.5% to restore bar speed.",
    };
  }

  // Condition B: Inside [R_min, R_max - 1] with RPE <= 9.0, or awaiting second confirmation at R_max
  if ((s1.inWorkingBand && s1.avgRpe <= 9.0) || s1.hitMaxAll) {
    const nextReps = s1.hitMaxAll ? rMax : Math.min(rMax, Math.max(rMin, avgReps + 1));
    return {
      action: "increase_reps",
      nextTargetWeightKg: latestWeight,
      nextTargetReps: nextReps,
      deltaKg: 0,
      reason: s1.hitMaxAll
        ? latestWeight === 0
          ? `Repeat ${rMax} reps once more at RPE ≤ 8.5 before progressing reps or trying a harder variation.`
          : `Repeat ${rMax} reps once more at RPE ≤ 8.5 before increasing weight.`
        : latestWeight === 0
          ? `Keep bodyweight and aim for ${nextReps} reps per set.`
          : `Keep ${latestWeight} kg and aim for ${nextReps} reps per set.`,
    };
  }

  return {
    action: "hold",
    nextTargetWeightKg: latestWeight,
    nextTargetReps: Math.max(rMin, Math.min(rMax, avgReps)),
    deltaKg: 0,
    reason: "Hold current load and solidify clean reps inside your target range.",
  };
}

/**
 * Evaluates scheduled Week 5–6 mesocycle deload or fatigue-based deload
 * (rolling 7-day avg RPE > 9.2 with >= 3 stagnant primary compound lifts).
 * Cuts prescribed volume by 40% sets and working loads by 10% (`setScale: 0.6, loadScale: 0.9`).
 */
export function evaluateDeloadTrigger(input: {
  mesocycleWeek?: number;
  nowMs?: number;
  recentSessions: readonly {
    dateMs: number;
    exercises: readonly {
      exerciseName: string;
      primaryCompound?: boolean;
      sets: readonly WorkoutProgressionSet[];
    }[];
  }[];
}): DeloadEvaluation {
  if (input.mesocycleWeek !== undefined && input.mesocycleWeek >= 5 && ((input.mesocycleWeek - 1) % 6) + 1 >= 5) {
    return {
      deloadRecommended: true,
      setScale: 0.6,
      loadScale: 0.9,
      stagnantPrimaryLifts: 0,
      reason: `Mesocycle Week ${input.mesocycleWeek} recovery deload: cut working sets by 40% and load by 10%.`,
    };
  }

  const now = input.nowMs ?? Date.now();
  const cutoff = now - WEEK_MS;
  const sevenDayRpes: number[] = [];
  const byLift = new Map<string, { dateMs: number; topE1rm: number }[]>();

  for (const session of input.recentSessions) {
    const inWindow = session.dateMs >= cutoff;
    for (const ex of session.exercises) {
      const completed = ex.sets.filter(
        (s) => s.completed !== false && s.weightKg > 0 && s.reps > 0 && s.type !== "warmup",
      );
      if (completed.length === 0) continue;
      if (inWindow) {
        for (const s of completed) {
          if (typeof s.rpe === "number" && Number.isFinite(s.rpe)) sevenDayRpes.push(s.rpe);
        }
      }
      if (ex.primaryCompound === true) {
        const topE1rm = Math.max(...completed.map((s) => s.weightKg * (1 + s.reps / 30)));
        const list = byLift.get(ex.exerciseName.toLowerCase()) ?? [];
        list.push({ dateMs: session.dateMs, topE1rm });
        byLift.set(ex.exerciseName.toLowerCase(), list);
      }
    }
  }

  const sevenDayAvgRpe =
    sevenDayRpes.length > 0
      ? Math.round((sevenDayRpes.reduce((a, b) => a + b, 0) / sevenDayRpes.length) * 100) / 100
      : undefined;

  let stagnantPrimaryLifts = 0;
  for (const entries of byLift.values()) {
    if (entries.length < 2) continue;
    const sorted = [...entries].sort((a, b) => b.dateMs - a.dateMs);
    if (sorted[0].topE1rm <= sorted[1].topE1rm) {
      stagnantPrimaryLifts++;
    }
  }

  if (sevenDayAvgRpe !== undefined && sevenDayAvgRpe > 9.2 && stagnantPrimaryLifts >= 3) {
    return {
      deloadRecommended: true,
      setScale: 0.6,
      loadScale: 0.9,
      sevenDayAvgRpe,
      stagnantPrimaryLifts,
      reason: `High systemic fatigue (7d avg RPE ${sevenDayAvgRpe} with ${stagnantPrimaryLifts} stalled lifts): 1-week deload (-40% sets, -10% load).`,
    };
  }

  return {
    deloadRecommended: false,
    setScale: 1,
    loadScale: 1,
    ...(sevenDayAvgRpe !== undefined ? { sevenDayAvgRpe } : {}),
    stagnantPrimaryLifts,
  };
}
