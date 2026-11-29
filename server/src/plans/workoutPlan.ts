import type { WorkoutPlanRequest } from "../../../shared/api";
import type { WorkoutDay, WorkoutExercise, WorkoutPlan } from "../../../shared/plans";
import type { Ai } from "../ai/model";
import { workoutPlanPrompt } from "../ai/prompts";

type WorkoutPlanOptions = WorkoutPlanRequest;

// Preset routines for offline generation
const FULL_BODY_DAY_A: WorkoutExercise[] = [
  { name: "Barbell Back Squat", sets: 3, reps: "8-10", restSeconds: 90, notes: "Focus on depth and keeping chest up" },
  { name: "Flat Barbell Bench Press", sets: 3, reps: "8-10", restSeconds: 90, notes: "Control the eccentric, touch chest" },
  { name: "Bent-Over Barbell Row", sets: 3, reps: "10-12", restSeconds: 75, notes: "Pull with elbows, squeeze lats" },
  { name: "Standing Dumbbell Overhead Press", sets: 3, reps: "10-12", restSeconds: 75, notes: "Core tight, full lockout overhead" },
  { name: "Romanian Deadlift", sets: 3, reps: "10-12", restSeconds: 90, notes: "Hinge at the hips, feel hamstring stretch" },
  { name: "Hanging Knee / Leg Raises", sets: 3, reps: "12-15", restSeconds: 60, notes: "Controlled movement without swinging" },
];

const FULL_BODY_DAY_B: WorkoutExercise[] = [
  { name: "Conventional Deadlift", sets: 3, reps: "6-8", restSeconds: 120, notes: "Brace core, drive through the floor" },
  { name: "Incline Dumbbell Press", sets: 3, reps: "10-12", restSeconds: 75, notes: "30-degree incline for upper chest" },
  { name: "Lat Pulldown / Pull-ups", sets: 3, reps: "8-10", restSeconds: 75, notes: "Full stretch at top, pull to collarbone" },
  { name: "Dumbbell Bulgarian Split Squat", sets: 3, reps: "10-12 / leg", restSeconds: 75, notes: "Keep torso upright, drive front heel" },
  { name: "Dumbbell Lateral Raises", sets: 3, reps: "12-15", restSeconds: 60, notes: "Slight forward lean, raise to shoulder level" },
  { name: "Plank / Abdominal Rollout", sets: 3, reps: "45-60s", restSeconds: 60, notes: "Keep glutes and abs fully engaged" },
];

const PUSH_DAY: WorkoutExercise[] = [
  { name: "Barbell Bench Press", sets: 4, reps: "8-10", restSeconds: 90, notes: "Primary horizontal push strength" },
  { name: "Incline Dumbbell Press", sets: 3, reps: "10-12", restSeconds: 75, notes: "Target upper clavicular chest" },
  { name: "Seated Dumbbell Shoulder Press", sets: 3, reps: "8-10", restSeconds: 75, notes: "Full range of motion overhead" },
  { name: "Cable Chest Flyes / Pec Deck", sets: 3, reps: "12-15", restSeconds: 60, notes: "Focus on deep chest stretch and squeeze" },
  { name: "Dumbbell Lateral Raise", sets: 4, reps: "12-15", restSeconds: 60, notes: "Control the descent for side delt growth" },
  { name: "Overhead Rope Triceps Extension", sets: 3, reps: "12-15", restSeconds: 60, notes: "Full triceps long-head extension" },
];

const PULL_DAY: WorkoutExercise[] = [
  { name: "Barbell Deadlift or Rack Pull", sets: 3, reps: "6-8", restSeconds: 120, notes: "Posterior chain power builder" },
  { name: "Wide-Grip Lat Pulldown / Pull-ups", sets: 4, reps: "8-10", restSeconds: 75, notes: "Wide back development" },
  { name: "Seated Cable Row", sets: 3, reps: "10-12", restSeconds: 75, notes: "Squeeze shoulder blades together" },
  { name: "Single-Arm Dumbbell Row", sets: 3, reps: "10-12 / arm", restSeconds: 60, notes: "Full range row into hip" },
  { name: "Face Pulls", sets: 3, reps: "15-20", restSeconds: 60, notes: "Rear delts and rotator cuff health" },
  { name: "Incline Dumbbell Bicep Curls", sets: 3, reps: "10-12", restSeconds: 60, notes: "Deep bicep stretch on incline" },
];

const LEGS_DAY: WorkoutExercise[] = [
  { name: "Barbell Back Squat", sets: 4, reps: "8-10", restSeconds: 120, notes: "Quad & glute hypertrophy foundation" },
  { name: "Romanian Deadlift (RDL)", sets: 3, reps: "8-10", restSeconds: 90, notes: "Hamstring stretch and glute drive" },
  { name: "Leg Press", sets: 3, reps: "12-15", restSeconds: 75, notes: "Constant tension, no locking out knees" },
  { name: "Lying or Seated Leg Curls", sets: 3, reps: "12-15", restSeconds: 60, notes: "Slow 2-second negative eccentric" },
  { name: "Walking Dumbbell Lunges", sets: 3, reps: "12 steps / leg", restSeconds: 60, notes: "Unilateral quad & glute stability" },
  { name: "Standing Calf Raises", sets: 4, reps: "15-20", restSeconds: 45, notes: "Hold stretch at bottom for 1 second" },
];

const UPPER_DAY: WorkoutExercise[] = [
  { name: "Incline Barbell Bench Press", sets: 3, reps: "8-10", restSeconds: 90, notes: "Upper chest and triceps focus" },
  { name: "Weighted or Bodyweight Dips", sets: 3, reps: "8-12", restSeconds: 75, notes: "Slight forward lean for chest emphasis" },
  { name: "Chest-Supported T-Bar Row", sets: 3, reps: "10-12", restSeconds: 75, notes: "Heavy mid-back thickness" },
  { name: "Neutral-Grip Lat Pulldown", sets: 3, reps: "10-12", restSeconds: 60, notes: "Lower lat engagement" },
  { name: "Cable Lateral Raises", sets: 3, reps: "12-15", restSeconds: 60, notes: "Smooth continuous tension on side delts" },
  { name: "Barbell EZ-Bar Curl superset Skull Crushers", sets: 3, reps: "10-12", restSeconds: 60, notes: "Arm hypertrophy finisher" },
];

const LOWER_DAY: WorkoutExercise[] = [
  { name: "Front Squat / Hack Squat", sets: 3, reps: "8-10", restSeconds: 90, notes: "Quad dominant knee flexion" },
  { name: "Barbell Hip Thrusts", sets: 3, reps: "10-12", restSeconds: 90, notes: "Glute lockout with 1-sec hold at top" },
  { name: "Leg Extensions", sets: 3, reps: "12-15", restSeconds: 60, notes: "Rectus femoris peak contraction" },
  { name: "Seated Hamstring Curl", sets: 3, reps: "12-15", restSeconds: 60, notes: "Strict form with no hip lifting" },
  { name: "Standing Calf Raises", sets: 4, reps: "15-20", restSeconds: 45, notes: "Calf endurance and ankle stability" },
  { name: "Cable Woodchoppers / Pallof Press", sets: 3, reps: "12 / side", restSeconds: 45, notes: "Rotational core stability" },
];

/**
 * Generates a weekly plan: the model first, the preset splits below when the
 * model is down or replies with something unusable.
 */
export async function generateWorkoutPlan(
  ai: Ai,
  options: WorkoutPlanOptions = {}
): Promise<WorkoutPlan> {
  const fitnessLevel =
    options.fitnessLevel ??
    (options.profile?.resistanceTrainingExperience === "none"
      ? "beginner"
      : options.profile?.resistanceTrainingExperience ?? "beginner");

  const rawFreq = options.profile?.weeklyWorkouts ?? "3-5";
  const daysPerWeek =
    options.daysPerWeek ??
    (rawFreq === "0-2" ? 2 : rawFreq === "6+" ? 5 : 4);

  const goalStr =
    options.goal ??
    (options.profile?.goal === "lose"
      ? "fat_loss"
      : options.profile?.goal === "gain"
      ? "hypertrophy"
      : "fitness");

  const focus = options.focus ?? options.profile?.trainingFocus ?? "hypertrophy";

  const serverGoal: "strength" | "hypertrophy" | "endurance" | "fat_loss" | "general" =
    goalStr === "fitness" ? "endurance" : goalStr;

  try {
    const reply = await ai.json(
      workoutPlanPrompt({
        fitnessLevel,
        goal: serverGoal,
        daysPerWeek,
        equipment: ["barbell", "dumbbells", "cables", "machines", "bodyweight"],
        sessionMinutes: 50,
      }),
      { timeoutMs: 90_000 }
    );
    const plan = normalizeModelPlan(reply);
    if (plan) return plan;
  } catch {
    // Model unavailable: fall back to the preset splits below.
  }

  // Adjust rep ranges & rest based on focus
  const adjustExerciseForFocus = (ex: WorkoutExercise): WorkoutExercise => {
    if (focus === "strength") {
      return {
        ...ex,
        sets: Math.min(ex.sets + 1, 5),
        reps: ex.reps.includes("s") || ex.reps.includes("leg") ? ex.reps : "4-6",
        restSeconds: Math.max(ex.restSeconds, 120),
      };
    }
    if (focus === "fitness") {
      return {
        ...ex,
        reps: ex.reps.includes("s") || ex.reps.includes("leg") ? ex.reps : "12-15",
        restSeconds: Math.min(ex.restSeconds, 60),
      };
    }
    return ex; // hypertrophy default (8-12 reps)
  };

  const mapDays = (days: WorkoutDay[]): WorkoutDay[] =>
    days.map((d) => ({
      ...d,
      exercises: d.exercises.map(adjustExerciseForFocus),
    }));

  let generatedDays: WorkoutDay[] = [];

  if (daysPerWeek <= 2) {
    // 2-Day Full Body Split
    generatedDays = [
      {
        name: "Day 1 — Full Body Strength & Compound",
        focus: "Full Body Foundation",
        exercises: FULL_BODY_DAY_A,
      },
      {
        name: "Day 2 — Full Body Hypertrophy & Posterior",
        focus: "Full Body Balance",
        exercises: FULL_BODY_DAY_B,
      },
    ];
  } else if (daysPerWeek === 3) {
    // 3-Day Push / Pull / Legs Split
    generatedDays = [
      {
        name: "Day 1 — Push (Chest, Shoulders & Triceps)",
        focus: "Chest, Anterior Delts & Triceps",
        exercises: PUSH_DAY,
      },
      {
        name: "Day 2 — Pull (Back, Rear Delts & Biceps)",
        focus: "Lats, Upper Back & Biceps",
        exercises: PULL_DAY,
      },
      {
        name: "Day 3 — Legs & Core",
        focus: "Quads, Hamstrings & Abdominals",
        exercises: LEGS_DAY,
      },
    ];
  } else if (daysPerWeek === 4) {
    // 4-Day Upper / Lower Split
    generatedDays = [
      {
        name: "Day 1 — Upper Body Heavy",
        focus: "Chest, Back, Shoulders & Arms",
        exercises: UPPER_DAY,
      },
      {
        name: "Day 2 — Lower Body Quad & Glute Focus",
        focus: "Quads, Glutes & Calves",
        exercises: LEGS_DAY,
      },
      {
        name: "Day 3 — Upper Body Volume & Hypertrophy",
        focus: "Chest, Delts, Lats & Arms",
        exercises: PUSH_DAY,
      },
      {
        name: "Day 4 — Lower Body Hamstrings & Posterior Chain",
        focus: "Hamstrings, Glutes & Core",
        exercises: LOWER_DAY,
      },
    ];
  } else {
    // 5+ Day Push / Pull / Legs / Upper / Lower Split
    generatedDays = [
      {
        name: "Day 1 — Push (Chest, Shoulders & Triceps)",
        focus: "Chest & Anterior Delts",
        exercises: PUSH_DAY,
      },
      {
        name: "Day 2 — Pull (Back & Biceps)",
        focus: "Lats, Mid-Back & Biceps",
        exercises: PULL_DAY,
      },
      {
        name: "Day 3 — Legs & Calves",
        focus: "Quads, Hamstrings & Calves",
        exercises: LEGS_DAY,
      },
      {
        name: "Day 4 — Upper Body Hypertrophy",
        focus: "Arms, Shoulders & Upper Chest",
        exercises: UPPER_DAY,
      },
      {
        name: "Day 5 — Lower Body & Posterior Chain",
        focus: "Hamstrings, Glutes & Core",
        exercises: LOWER_DAY,
      },
    ];
  }

  const focusLabel =
    focus === "strength"
      ? "Maximum Strength & Power"
      : focus === "fitness"
      ? "Conditioning & General Fitness"
      : "Muscle Growth & Hypertrophy";

  return {
    days: mapDays(generatedDays),
    notes: `Program optimized for ${fitnessLevel.toUpperCase()} lifters with a focus on ${focusLabel}. Rest 1-2 days between heavy sessions and apply progressive overload weekly.`,
  };
}

/** Model output is untrusted: keep only well-formed days and exercises. */
function normalizeModelPlan(raw: unknown): WorkoutPlan | null {
  const plan = raw as { days?: unknown; notes?: unknown } | null;
  if (!plan || !Array.isArray(plan.days)) return null;

  const days: WorkoutDay[] = plan.days.flatMap((rawDay): WorkoutDay[] => {
    const day = rawDay as Record<string, unknown>;
    if (typeof day.name !== "string" || !Array.isArray(day.exercises)) return [];
    const exercises: WorkoutExercise[] = day.exercises.flatMap((rawExercise): WorkoutExercise[] => {
      const ex = rawExercise as Record<string, unknown>;
      if (typeof ex.name !== "string") return [];
      return [
        {
          name: ex.name,
          sets: clampInt(ex.sets, 1, 10, 3),
          reps: typeof ex.reps === "string" || typeof ex.reps === "number" ? String(ex.reps) : "8-12",
          restSeconds: clampInt(ex.restSeconds, 15, 600, 90),
          notes: typeof ex.notes === "string" ? ex.notes : undefined,
        },
      ];
    });
    if (exercises.length === 0) return [];
    return [{ name: day.name, focus: typeof day.focus === "string" ? day.focus : "", exercises }];
  });

  if (days.length === 0) return null;
  return { days, notes: typeof plan.notes === "string" ? plan.notes : undefined };
}

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  const n = typeof value === "number" ? value : typeof value === "string" ? parseInt(value, 10) : NaN;
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
}
