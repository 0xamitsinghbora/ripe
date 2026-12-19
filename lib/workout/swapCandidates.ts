import { EXERCISE_CATALOG } from "@/lib/workout/workoutCatalog";
import { listNames } from "@/lib/utils/listNames";
import type { WorkoutInjury } from "@/shared/domain";
import {
  estimateSubstituteWeightKg,
  EXERCISE_LIBRARY,
  findLibraryExercise,
  isExerciseSafeForInjuries,
  type Equipment,
  type LibraryExercise,
} from "@/shared/planning/exerciseLibrary";
import type { WorkoutPlan } from "@/shared/plans";
import { toEquipmentType, toMuscleGroup } from "./dayRoutine";
import { repsAfterSwap } from "./loads";
import type { RoutineExerciseTemplate } from "./sessionTypes";

/** An exercise to use in place of another, in the session's own words. */
export type SwapChoice = {
  exerciseId: string;
  exerciseName: string;
  muscleGroup: string;
  equipment: string;
  /** A starting weight worked out from the old exercise; 0 when unknown. */
  startingWeightKg: number;
  reason: string;
};

type JointTag = LibraryExercise["jointStressTags"][number];

/** What to call the joint a tag loads, in "easier on your ___". */
const JOINT: Record<JointTag, string | undefined> = {
  knee_high_shear: "knees",
  knee_flexion_load: "knees",
  lumbar_axial_load: "back",
  lumbar_shear: "back",
  lumbar_flexion: "back",
  shoulder_anterior: "shoulders",
  shoulder_overhead: "shoulders",
  elbow: "elbows",
  wrist_extension: "wrists",
  high_impact: undefined,
};

const KIT: Record<Equipment, string> = {
  barbell: "Barbell",
  dumbbell: "Dumbbells",
  machine: "Machine",
  cable: "Cable",
  kettlebell: "Kettlebell",
  band: "Resistance band",
  bodyweight: "Bodyweight",
};

const joints = (ex: LibraryExercise) =>
  new Set(ex.jointStressTags.flatMap((tag) => JOINT[tag] ?? []));

/** "Dumbbells · easier on your shoulders": the kit, then the joints it spares. */
function reasonFor(from: LibraryExercise, to: LibraryExercise): string {
  const kit = to.equipment.map((e) => KIT[e]).join(", ") || "Bodyweight";
  const kept = joints(to);
  const spared = [...joints(from)].filter((joint) => !kept.has(joint));
  return spared.length > 0 ? `${kit} · easier on your ${listNames(spared)}` : kit;
}

/** A library exercise as a swap for another, with a starting weight and a reason. */
export function asChoice(from: LibraryExercise, ex: LibraryExercise, weightKg: number): SwapChoice {
  const hit = EXERCISE_CATALOG.find((e) => e.id === ex.id);
  return {
    exerciseId: ex.id,
    exerciseName: ex.name,
    muscleGroup: hit?.muscleGroup ?? toMuscleGroup(ex.primary[0]),
    equipment: hit?.equipment ?? toEquipmentType(ex.equipment[0]),
    startingWeightKg: estimateSubstituteWeightKg(from.id, ex.id, weightKg),
    reason: reasonFor(from, ex),
  };
}

const MAX_CHOICES = 6;

type Options = {
  equipment?: readonly Equipment[];
  injuries?: readonly WorkoutInjury[];
  weightKg?: number;
};

/**
 * Exercises that train the same main muscle the same way, with everything
 * they need at hand and nothing that loads a sore joint.
 */
export function swapCandidates(
  from: { exerciseId: string; exerciseName: string },
  { equipment, injuries = [], weightKg = 0 }: Options = {},
): SwapChoice[] {
  const current = findLibraryExercise(from.exerciseId) ?? findLibraryExercise(from.exerciseName);
  if (!current) return [];
  const kit = equipment && equipment.length > 0 ? new Set<Equipment>([...equipment, "bodyweight"]) : null;
  const timed = current.repStyle === "seconds";
  return EXERCISE_LIBRARY.filter(
    (ex) =>
      ex.id !== current.id &&
      ex.pattern === current.pattern &&
      ex.primary.some((m) => current.primary.includes(m)) &&
      // Reps can't stand in for seconds.
      (ex.repStyle === "seconds") === timed &&
      isExerciseSafeForInjuries(ex, injuries) &&
      (!kit || ex.equipment.every((e) => kit.has(e))),
  )
    .slice(0, MAX_CHOICES)
    .map((ex) => asChoice(current, ex, weightKg));
}

/** Every exercise whose name, muscle or kit matches what was typed. */
export function searchExercises(query: string): SwapChoice[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  return EXERCISE_CATALOG.filter((ex) =>
    [ex.name, ex.muscleGroup, ex.equipment].some((field) => field.toLowerCase().includes(q)),
  ).map((ex) => ({
    exerciseId: ex.id,
    exerciseName: ex.name,
    muscleGroup: ex.muscleGroup,
    equipment: ex.equipment,
    startingWeightKg: 0,
    reason: `${ex.muscleGroup} · ${ex.equipment}`,
  }));
}

/** The plan with one exercise replaced for good; sets, reps and rest stay. */
export function swapInPlan(
  plan: WorkoutPlan,
  dayIndex: number,
  from: string,
  to: Pick<SwapChoice, "exerciseId" | "exerciseName">,
): WorkoutPlan {
  const name = from.toLowerCase();
  return {
    ...plan,
    days: plan.days.map((day, i) =>
      i === dayIndex
        ? {
            ...day,
            exercises: day.exercises.map((ex) =>
              ex.name.toLowerCase() === name
                ? {
                    ...ex,
                    name: to.exerciseName,
                    exerciseId: to.exerciseId,
                    reps: repsAfterSwap(ex.reps, to),
                    notes: findLibraryExercise(to.exerciseId)?.cue,
                  }
                : ex,
            ),
          }
        : day,
    ),
  };
}

/** The swap with the old exercise's sets, reps and rest. Its next target no longer fits. */
export function asTemplate(to: SwapChoice, old: RoutineExerciseTemplate): RoutineExerciseTemplate {
  return {
    exerciseId: to.exerciseId,
    exerciseName: to.exerciseName,
    muscleGroup: to.muscleGroup,
    equipment: to.equipment,
    targetSets: old.targetSets,
    targetReps: repsAfterSwap(old.targetReps, to),
    restTimerSeconds: old.restTimerSeconds,
    ...(to.startingWeightKg > 0 ? { nextWeightKg: to.startingWeightKg } : {}),
  };
}
