import type { WorkoutInjury } from "@/shared/domain";
import {
  findLibraryExercise,
  isExerciseSafeForInjuries,
  type Equipment,
  type LibraryExercise,
  type Muscle,
  type Pattern,
} from "@/shared/planning/exerciseLibrary";
import { listNames } from "@/lib/utils/listNames";
import { asChoice, type SwapChoice } from "./swapCandidates";

type Cues = { before: string; after: string };

/** How to set up and how to move, for each kind of exercise; its own cue goes between them. */
const PATTERN_CUES: Record<Pattern, Cues> = {
  squat: { before: "Feet shoulder-width, toes slightly out", after: "Knees follow your toes, whole foot stays down" },
  hinge: { before: "Soft knees, back flat from head to hips", after: "Push the hips back, then stand tall" },
  lunge: { before: "Stand tall, feet hip-width", after: "Drop straight down, push up through the front foot" },
  h_push: { before: "Feet flat, chest up, wrists over elbows", after: "Lower for 2 seconds, breathe out as you push" },
  v_push: { before: "Ribs down, squeeze your glutes", after: "Press overhead without arching your back" },
  h_pull: { before: "Chest up, back flat", after: "Pull with your elbows, squeeze for a second" },
  v_pull: { before: "Shoulders down, away from your ears", after: "Pull your elbows down, come back slowly" },
  iso_chest: { before: "Slight bend in the elbows, chest up", after: "Open slowly, squeeze your chest to finish" },
  iso_delt_side: { before: "Stand tall, slight bend in the elbows", after: "Lift to shoulder height, lower for 2 seconds" },
  iso_delt_rear: { before: "Chest up, shoulders down", after: "Open wide, squeeze between the shoulder blades" },
  iso_biceps: { before: "Elbows by your sides", after: "Only the forearms move, lower slowly" },
  iso_triceps: { before: "Elbows still, shoulders down", after: "Straighten fully, come back slowly" },
  iso_quads: { before: "Sit or stand tall, core tight", after: "Squeeze the thigh at the top" },
  iso_hams: { before: "Hips still, core tight", after: "Curl smoothly, take 3 seconds back" },
  iso_glutes: { before: "Feet flat, ribs down", after: "Squeeze your glutes at the top for a second" },
  calves: { before: "Stand tall, weight on the balls of your feet", after: "Pause at the top, stretch at the bottom" },
  core_anti_ext: { before: "Ribs down, belly tight", after: "Keep breathing, stop if your back arches" },
  core_rot: { before: "Hips still, belly tight", after: "Move slowly, keep breathing" },
  conditioning: { before: "Start easy and find a steady rhythm", after: "Slow down if you can't talk" },
};

const SIDE: Partial<Record<LibraryExercise["repStyle"], string>> = { per_side: "Finish one side, then the other" };

/** Three short cues, or none for an exercise the library doesn't know. */
export function exerciseCues(idOrName: string): string[] {
  const ex = findLibraryExercise(idOrName);
  if (!ex) return [];
  const { before, after } = PATTERN_CUES[ex.pattern];
  return [before, ex.cue, SIDE[ex.repStyle] ?? after];
}

const MUSCLE_NAMES: Record<Muscle, string> = {
  chest: "chest",
  back: "back",
  shoulders: "shoulders",
  quads: "front of your thighs",
  hamstrings: "back of your thighs",
  glutes: "glutes",
  biceps: "biceps",
  triceps: "triceps",
  calves: "calves",
  core: "belly",
};

/** "Chest, shoulders and triceps". */
export function feelItIn(idOrName: string): string {
  const ex = findLibraryExercise(idOrName);
  const line = listNames([...(ex?.primary ?? []), ...(ex?.secondary ?? [])].slice(0, 3).map((m) => MUSCLE_NAMES[m]));
  return line.charAt(0).toUpperCase() + line.slice(1);
}

/** The same move from easiest to hardest. */
const LADDERS: readonly (readonly string[])[] = [
  ["wall-push-up", "incline-push-up", "ex-pushups", "decline-push-up", "ex-dips-chest"],
  ["ex-db-bench", "ex-bench-press"],
  ["bw-squat", "goblet-squat", "ex-squat", "ex-front-squat"],
  ["bw-squat", "kb-goblet-squat"],
  ["bw-split-squat", "bw-reverse-lunge", "ex-lunges", "ex-bulgarian-split-squat"],
  ["bw-sl-hinge", "ex-db-rdl", "ex-rdl", "ex-deadlift"],
  ["incline-pike-push-up", "pike-push-up", "hspu"],
  ["ex-db-shoulder-press", "ex-ohp"],
  ["doorframe-row", "inverted-row"],
  ["chest-supported-db-row", "ex-db-row", "ex-barbell-row"],
  ["superman-lat-pull", "negative-pull-up", "ex-chinup", "ex-pullup"],
  ["glute-bridge", "sl-glute-bridge"],
  ["db-hip-thrust", "ex-hip-thrust"],
  ["sliding-leg-curl", "nordic-curl"],
  ["wall-triceps-extension", "bench-dip", "diamond-push-up"],
  ["straight-leg-raise", "wall-sit", "sissy-squat"],
  ["dead-bug", "ex-ab-wheel"],
];

type Limits = { equipment?: readonly Equipment[]; injuries?: readonly WorkoutInjury[]; weightKg?: number };

/**
 * The next version up or down that this person can do today: they have the
 * equipment, and it doesn't load a sore joint. Undefined at the end of a ladder.
 */
export function progression(
  from: { exerciseId: string; exerciseName: string },
  direction: "easier" | "harder",
  { equipment, injuries = [], weightKg = 0 }: Limits = {},
): SwapChoice | undefined {
  const current = findLibraryExercise(from.exerciseId) ?? findLibraryExercise(from.exerciseName);
  if (!current) return undefined;
  const kit = equipment && equipment.length > 0 ? new Set<Equipment>([...equipment, "bodyweight"]) : null;
  for (const ladder of LADDERS) {
    const at = ladder.indexOf(current.id);
    if (at < 0) continue;
    const steps = direction === "harder" ? ladder.slice(at + 1) : ladder.slice(0, at).reverse();
    const found = steps
      .map((id) => findLibraryExercise(id))
      .find(
        (ex): ex is LibraryExercise =>
          ex !== undefined && isExerciseSafeForInjuries(ex, injuries) && (!kit || ex.equipment.every((e) => kit.has(e))),
      );
    if (found) return asChoice(current, found, weightKg);
  }
  return undefined;
}
