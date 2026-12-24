/**
 * Deterministic workout safety, volume, balance, equipment, and myth auditor.
 * Authoritative over any LLM commentary: Gemini may explain nuance, never
 * silence or downgrade a flag emitted here.
 */

import type { WorkoutInjury } from "../domain";
import {
  EXERCISE_LIBRARY,
  findLibraryExercise,
  getExerciseSubstitutes,
  isExerciseSafeForInjuries,
  type Equipment,
  type Level,
  type LibraryExercise,
  type Muscle,
} from "./exerciseLibrary";

export type WorkoutAuditVerdict = "good_fit" | "modify" | "skip_or_caution";
export type WorkoutFlagSeverity = "info" | "caution" | "high";
export type WorkoutFlagKind =
  | "injury_risk"
  | "pain_history"
  | "equipment_mismatch"
  | "excessive_volume"
  | "muscle_imbalance"
  | "recovery_or_rest"
  | "myth_claim"
  | "unmatched_exercise";

export type WorkoutAuditSuggestedFix =
  | { type: "swap"; exerciseId: string; exerciseName: string; reason: string }
  | { type: "trim_sets"; targetSets: number; reason: string }
  | { type: "set_rest"; restSeconds: number; reason: string };

export type WorkoutAuditFlag = {
  id: string;
  kind: WorkoutFlagKind;
  severity: WorkoutFlagSeverity;
  exerciseIndex?: number;
  title: string;
  explanation: string;
  suggestedFix?: WorkoutAuditSuggestedFix;
};

export type ExtractedWorkoutExercise = {
  rawName: string;
  exerciseId?: string;
  muscleGroup?: string;
  equipment?: string;
  sets: number;
  reps: string;
  restSeconds?: number;
  notes?: string;
};

export type ExtractedWorkoutClaim = {
  claim: string;
  verdict?: "supported" | "mixed_nuanced" | "misleading" | "unsupported";
  truth?: string;
};

export type ExtractedWorkout = {
  title: string;
  exercises: ExtractedWorkoutExercise[];
  claims: ExtractedWorkoutClaim[];
};

export type WorkoutAuditProfile = {
  level?: Level;
  goal?: string;
  equipment?: readonly string[];
  injuries?: readonly string[];
  daysPerWeek?: number;
};

export type WorkoutAuditReport = {
  verdict: WorkoutAuditVerdict;
  summary: string;
  flags: WorkoutAuditFlag[];
  totalWorkingSets: number;
  estimatedMinutes: number;
};

export type RecentPainNote = {
  exerciseName: string;
  note: string;
};

const MAX_SESSION_SETS_BY_LEVEL: Record<Level, number> = {
  beginner: 18,
  intermediate: 24,
  advanced: 30,
};

const MAX_PER_MUSCLE_SESSION_SETS: Record<Level, number> = {
  beginner: 8,
  intermediate: 12,
  advanced: 15,
};

const MYTH_RULES: readonly {
  id: string;
  pattern: RegExp;
  title: string;
  explanation: string;
  severity: WorkoutFlagSeverity;
}[] = [
  {
    id: "myth_spot_reduction",
    pattern: /\b(spot\s+reduc|melt(?:s|ing)?\s+(?:lower\s+)?belly\s+fat|burn(?:s|ing)?\s+(?:belly|arm|thigh|back|stubborn)\s+fat|lose\s+(?:belly|thigh|arm)\s+fat\s+in\s+\d+\s*(?:day|week)s?|targeted\s+fat\s+loss)\b/i,
    title: "Spot reduction doesn't work",
    explanation:
      "Exercises strengthen the muscle underneath, but your body decides where fat comes off from overall. Fat loss comes from a steady calorie deficit plus sleep and movement.",
    severity: "caution",
  },
  {
    id: "myth_sweat_fat_loss",
    pattern: /\b(sweat(?:ing)?\s+(?:burns?|is)\s+fat|fat\s+crying|sauna\s+suit\s+(?:for\s+)?fat|wrap\s+(?:your\s+)?(?:stomach|waist)\s+to\s+burn)\b/i,
    title: "Sweat isn't fat loss",
    explanation:
      "Sweating only drops water weight that returns when you drink. Judge workouts by progress, energy, and consistency — not how soaked your shirt gets.",
    severity: "caution",
  },
  {
    id: "myth_high_rep_toning",
    pattern: /\b(high\s+reps?\s+to\s+tone|toning\s+(?:light\s+weights?|only)|light\s+weight\s+burns?\s+fat\s+heavy\s+builds?\s+bulk|women\s+should\s+(?:not|never)\s+lift\s+heavy)\b/i,
    title: "“Toning” is just muscle + lower body fat",
    explanation:
      "Light weights aren't magically better for “toning.” Training close to effort across 6–20 reps builds strength and muscle safely for everyone.",
    severity: "info",
  },
  {
    id: "myth_no_rest_daily",
    pattern: /\b(every\s*day\s+(?:to\s+failure|abs?\s+and\s+arms?|train\s+(?:the\s+)?same\s+muscle)|no\s+rest\s+days?\s+needed|30[\s-]?day\s+\d{3,}\s+(?:push[\s-]?ups?|squats?|sit[\s-]?ups?))\b/i,
    title: "Muscles grow during recovery",
    explanation:
      "Training the same muscle hard every single day spikes joint fatigue without better results. Give worked muscles 48 hours between hard sessions.",
    severity: "caution",
  },
  {
    id: "myth_soreness_growth",
    pattern: /\b(no\s+pain\s+no\s+gain|if\s+you(?:'re|\s+are)\s+not\s+sore\s+it\s+didn'?t\s+work|soreness\s+means\s+growth)\b/i,
    title: "Soreness isn't required for progress",
    explanation:
      "Pain is a stop signal, not a badge. Track gradual increases in reps, control, or load over weeks instead of chasing soreness.",
    severity: "info",
  },
];

const EQUIPMENT_ALIASES: Record<string, Equipment> = {
  barbell: "barbell",
  dumbbell: "dumbbell",
  dumbbells: "dumbbell",
  db: "dumbbell",
  machine: "machine",
  machines: "machine",
  cable: "cable",
  cables: "cable",
  bodyweight: "bodyweight",
  body: "bodyweight",
  kettlebell: "kettlebell",
  kb: "kettlebell",
  band: "band",
  bands: "band",
  resistance_band: "band",
};

function normalizeEquipment(values?: readonly string[]): Equipment[] | undefined {
  if (!values || values.length === 0) return undefined;
  const out = new Set<Equipment>();
  for (const v of values) {
    const key = v.trim().toLowerCase();
    const mapped = Object.hasOwn(EQUIPMENT_ALIASES, key) ? EQUIPMENT_ALIASES[key] : undefined;
    if (mapped) out.add(mapped);
  }
  // Bodyweight is always available.
  out.add("bodyweight");
  return [...out];
}

function isPush(ex: LibraryExercise): boolean {
  return ex.pattern === "h_push" || ex.pattern === "v_push" || ex.pattern === "iso_chest";
}

function isPull(ex: LibraryExercise): boolean {
  return ex.pattern === "h_pull" || ex.pattern === "v_pull" || ex.pattern === "iso_delt_rear";
}

function pickSwap(
  ex: LibraryExercise,
  injuries: readonly WorkoutInjury[],
  equipment: readonly Equipment[] | undefined,
): LibraryExercise | undefined {
  const allowedEquipment: Equipment[] = equipment ? [...equipment] : ["bodyweight", "dumbbell", "barbell", "cable", "machine", "kettlebell", "band"];
  const subs = getExerciseSubstitutes(ex.id, allowedEquipment, injuries);
  if (subs.length > 0) return subs[0];
  return EXERCISE_LIBRARY.find(
    (cand) =>
      cand.id !== ex.id &&
      cand.pattern === ex.pattern &&
      isExerciseSafeForInjuries(cand, injuries) &&
      cand.equipment.some((eq) => allowedEquipment.includes(eq)),
  );
}

/** Deterministic workout safety & debunk audit. */
export function auditWorkout(
  workout: ExtractedWorkout,
  profile: WorkoutAuditProfile = {},
  options: { rawContextText?: string; recentPainNotes?: readonly RecentPainNote[] } = {},
): WorkoutAuditReport {
  const level: Level = profile.level ?? "beginner";
  const injuries = (profile.injuries ?? []) as WorkoutInjury[];
  const equipment = normalizeEquipment(profile.equipment);
  const flags: WorkoutAuditFlag[] = [];

  let totalWorkingSets = 0;
  let estimatedSeconds = 300; // 5 min warm-up
  let pushSets = 0;
  let pullSets = 0;
  const muscleSets = new Map<Muscle, number>();

  for (let i = 0; i < workout.exercises.length; i++) {
    const item = workout.exercises[i];
    const sets = Math.max(1, Math.min(20, Math.round(item.sets || 3)));
    const rest = item.restSeconds !== undefined ? Math.max(0, Math.min(300, Math.round(item.restSeconds))) : 90;
    totalWorkingSets += sets;
    estimatedSeconds += sets * (40 + rest) + 60;

    const lib =
      (item.exerciseId ? findLibraryExercise(item.exerciseId) : undefined) ??
      findLibraryExercise(item.rawName);

    if (!lib) {
      flags.push({
        id: `unmatched-${i}`,
        kind: "unmatched_exercise",
        severity: "info",
        exerciseIndex: i,
        title: `Double-check form for ${item.rawName}`,
        explanation:
          "This movement isn't in Ripe's exercise library, so joint stress couldn't be verified automatically. Start light and stop if anything pinches.",
      });
    } else {
      if (isPush(lib)) pushSets += sets;
      if (isPull(lib)) pullSets += sets;
      for (const m of lib.primary) {
        muscleSets.set(m, (muscleSets.get(m) ?? 0) + sets);
      }

      if (injuries.length > 0 && !isExerciseSafeForInjuries(lib, injuries)) {
        const swap = pickSwap(lib, injuries, equipment);
        flags.push({
          id: `injury-${i}`,
          kind: "injury_risk",
          severity: "high",
          exerciseIndex: i,
          title: `${lib.name} may aggravate your injury`,
          explanation: `This exercise places stress on a joint listed in your profile (${injuries.join(", ").replace(/_/g, " ")}). Not medical advice — stop if it hurts and check with a physio.`,
          ...(swap
            ? {
                suggestedFix: {
                  type: "swap" as const,
                  exerciseId: swap.id,
                  exerciseName: swap.name,
                  reason: `Lower stress alternative using ${swap.equipment.join(", ")}`,
                },
              }
            : {}),
        });
      } else if (equipment && !lib.equipment.some((eq) => equipment.includes(eq))) {
        const swap = pickSwap(lib, injuries, equipment);
        flags.push({
          id: `equipment-${i}`,
          kind: "equipment_mismatch",
          severity: "caution",
          exerciseIndex: i,
          title: `Needs ${lib.equipment.join(" / ")} you don't have listed`,
          explanation: `${lib.name} uses ${lib.equipment.join(" / ")}. You can swap it for a matching alternative below.`,
          ...(swap
            ? {
                suggestedFix: {
                  type: "swap" as const,
                  exerciseId: swap.id,
                  exerciseName: swap.name,
                  reason: `Uses ${swap.equipment.join(", ")}`,
                },
              }
            : {}),
        });
      }
    }

    // Excessive sets on a single move
    const perExerciseCap = level === "beginner" ? 5 : 6;
    if (sets > perExerciseCap) {
      flags.push({
        id: `sets-${i}`,
        kind: "excessive_volume",
        severity: sets >= 8 ? "high" : "caution",
        exerciseIndex: i,
        title: `${sets} sets of ${item.rawName} is high`,
        explanation: `For a ${level} lifter, extra sets past ${perExerciseCap} in one session usually add fatigue more than results.`,
        suggestedFix: {
          type: "trim_sets",
          targetSets: Math.min(4, perExerciseCap),
          reason: `Keep quality high without junk volume`,
        },
      });
    }

    // Very short rest on heavy compounds
    if (lib?.compound && item.restSeconds !== undefined && item.restSeconds < 45) {
      flags.push({
        id: `rest-${i}`,
        kind: "recovery_or_rest",
        severity: "info",
        exerciseIndex: i,
        title: `Short rest on ${lib.name}`,
        explanation: `${item.restSeconds}s rest on a compound lift turns strength work into conditioning and hurts form. Aim for 90–120s.`,
        suggestedFix: {
          type: "set_rest",
          restSeconds: 90,
          reason: "Better strength and form recovery",
        },
      });
    }

    // Recent pain notes (client-only privacy boundary)
    if (options.recentPainNotes?.length) {
      const lowerName = item.rawName.toLowerCase();
      const matchedPain = options.recentPainNotes.find((p) => {
        const pn = p.exerciseName.toLowerCase();
        return lowerName.includes(pn) || pn.includes(lowerName);
      });
      if (matchedPain) {
        const swap = lib ? pickSwap(lib, injuries, equipment) : undefined;
        flags.push({
          id: `pain-${i}`,
          kind: "pain_history",
          severity: "high",
          exerciseIndex: i,
          title: `You noted pain on ${matchedPain.exerciseName} recently`,
          explanation: `Last note: "${matchedPain.note}". Consider swapping or dropping load today.`,
          ...(swap
            ? {
                suggestedFix: {
                  type: "swap" as const,
                  exerciseId: swap.id,
                  exerciseName: swap.name,
                  reason: "Give that area a break",
                },
              }
            : {}),
        });
      }
    }
  }

  // Session total volume check
  const maxSessionSets = MAX_SESSION_SETS_BY_LEVEL[level];
  if (totalWorkingSets > maxSessionSets) {
    flags.push({
      id: "session-volume",
      kind: "excessive_volume",
      severity: totalWorkingSets > maxSessionSets + 8 ? "high" : "caution",
      title: `${totalWorkingSets} total sets is heavy for one session`,
      explanation: `A focused ${level} workout usually lands around 12–${maxSessionSets} working sets. Trimming a set per move keeps recovery on track.`,
    });
  }

  // Single-muscle junk volume check
  const muscleCap = MAX_PER_MUSCLE_SESSION_SETS[level];
  for (const [muscle, sets] of muscleSets.entries()) {
    if (sets > muscleCap) {
      flags.push({
        id: `muscle-volume-${muscle}`,
        kind: "excessive_volume",
        severity: "caution",
        title: `${sets} sets for ${muscle} in one day`,
        explanation: `Most lifters get the best growth from 6–${muscleCap} hard sets per muscle per session. Extra sets mainly add soreness.`,
      });
    }
  }

  // Push / pull imbalance inside the session (only when upper body is meaningful)
  if (pushSets >= 6 && pullSets === 0) {
    flags.push({
      id: "imbalance-push-only",
      kind: "muscle_imbalance",
      severity: "info",
      title: "Push-heavy with no pulling work",
      explanation: "If you repeat this standalone, balance it with rows or pull-downs on another day to keep your shoulders healthy.",
    });
  }

  // Myth check over title + claims + raw source text
  const mythHaystack = [
    workout.title,
    ...workout.claims.map((c) => c.claim),
    options.rawContextText ?? "",
  ].join("\n");
  for (const rule of MYTH_RULES) {
    if (rule.pattern.test(mythHaystack)) {
      flags.push({
        id: rule.id,
        kind: "myth_claim",
        severity: rule.severity,
        title: rule.title,
        explanation: rule.explanation,
      });
    }
  }

  const hasHigh = flags.some((f) => f.severity === "high");
  const hasCaution = flags.some((f) => f.severity === "caution");
  const verdict: WorkoutAuditVerdict = hasHigh ? "skip_or_caution" : hasCaution ? "modify" : "good_fit";
  const summary =
    verdict === "skip_or_caution"
      ? "Pause before doing this as written — there are safety or major volume flags for your profile."
      : verdict === "modify"
        ? "Solid base with a couple things worth tweaking for better safety and results."
        : "Looks well balanced and safe to save for your profile.";

  return {
    verdict,
    summary,
    flags,
    totalWorkingSets,
    estimatedMinutes: Math.max(10, Math.round(estimatedSeconds / 60)),
  };
}
