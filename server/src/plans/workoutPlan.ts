import type { WorkoutPlanRequest } from "../../../shared/api";
import type { WorkoutDay, WorkoutExercise, WorkoutPlan } from "../../../shared/plans";
import type { Ai } from "../ai/model";
import { workoutPlanPrompt } from "../ai/prompts";
import { generateRulesWorkoutPlan, normalizeWorkoutRequest } from "./engine/workoutEngine";

/**
 * Generates a personalised weekly plan: the model first, the rules engine
 * (engine/workoutEngine.ts) when the model is down, out of allowance, or
 * replies with something unusable. Both are built from the user's level,
 * goal, focus, training days, equipment and session length.
 */
export async function generateWorkoutPlan(ai: Ai, options: WorkoutPlanRequest = {}): Promise<WorkoutPlan> {
  const req = normalizeWorkoutRequest(options);
  const goal = options.goal ?? (req.bucket === "fitness" ? "fat_loss" : req.bucket);

  try {
    const reply = await ai.json(
      workoutPlanPrompt({
        fitnessLevel: req.level,
        goal: goal === "fitness" ? "endurance" : goal,
        daysPerWeek: req.days,
        equipment: req.equipment,
        sessionMinutes: req.sessionMinutes,
      }),
      { timeoutMs: 90_000 }
    );
    const plan = normalizeModelPlan(reply);
    if (plan) return plan;
  } catch {
    // Model unavailable: the rules engine below makes the plan.
  }

  const { plan, violations } = generateRulesWorkoutPlan(options);
  if (violations.length > 0) {
    console.warn(JSON.stringify({ event: "plan_quality_miss", kind: "workout", violations }));
  }
  return plan;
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
