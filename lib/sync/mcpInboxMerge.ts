import type { McpInboxItem, McpMealLogPayload, McpWorkoutLogPayload } from "@/shared/mcp";
import type { Meal, MealItem } from "@/shared/domain";
import { round1 } from "@/shared/math";
import { emptyNutrients, zeroMicros } from "@/shared/nutrition/nutrientShape";
import type { WorkoutSession, WorkoutSessionExercise, WorkoutSet } from "../workout/sessionTypes";
import type { StorageLike } from "../storage/types";

export const MCP_MEAL_ID_PREFIX = "mcp_";
export const MCP_WORKOUT_ID_PREFIX = "mcp_";

type MergeInput = {
  items: readonly McpInboxItem[];
  existingMeals: readonly Meal[];
  existingMealItems: readonly MealItem[];
  existingWorkouts: readonly WorkoutSession[];
};

export type MergeOutput = {
  meals: Meal[];
  mealItems: MealItem[];
  workouts: WorkoutSession[];
  appliedIds: string[];
  changedMeals: boolean;
  changedWorkouts: boolean;
};

function isFiniteNonNeg(n: unknown): n is number {
  return typeof n === "number" && Number.isFinite(n) && n >= 0;
}

function isValidMealPayload(raw: unknown): raw is McpMealLogPayload {
  if (!raw || typeof raw !== "object") return false;
  const p = raw as Partial<McpMealLogPayload>;
  if (typeof p.name !== "string" || !p.name.trim()) return false;
  if (typeof p.loggedAt !== "number" || !Number.isFinite(p.loggedAt) || p.loggedAt <= 0) return false;
  if (!Array.isArray(p.items) || p.items.length === 0) return false;
  return p.items.every(
    (item) =>
      typeof item.name === "string" &&
      item.name.trim().length > 0 &&
      isFiniteNonNeg(item.grams) &&
      item.grams > 0 &&
      isFiniteNonNeg(item.calories) &&
      isFiniteNonNeg(item.protein) &&
      isFiniteNonNeg(item.carbs) &&
      isFiniteNonNeg(item.fat),
  );
}

function isValidWorkoutPayload(raw: unknown): raw is McpWorkoutLogPayload {
  if (!raw || typeof raw !== "object") return false;
  const p = raw as Partial<McpWorkoutLogPayload>;
  if (typeof p.title !== "string" || !p.title.trim()) return false;
  if (typeof p.startedAt !== "number" || !Number.isFinite(p.startedAt) || p.startedAt <= 0) return false;
  if (!Array.isArray(p.exercises) || p.exercises.length === 0) return false;
  return p.exercises.every(
    (ex) =>
      typeof ex.exerciseName === "string" &&
      ex.exerciseName.trim().length > 0 &&
      Array.isArray(ex.sets) &&
      ex.sets.length > 0 &&
      ex.sets.every(
        (s) =>
          isFiniteNonNeg(s.reps) &&
          s.reps > 0 &&
          isFiniteNonNeg(s.weightKg),
      ),
  );
}

/**
 * Pure, idempotent merger for pending `mcp_inbox_items` into local MMKV arrays.
 * Uses deterministic `mcp_<inboxId>` keys so duplicate pulls never double-log.
 * Skips malformed payloads without throwing so sync stays resilient.
 */
export function mergeMcpInboxItems(input: MergeInput): MergeOutput {
  const meals = [...input.existingMeals];
  const mealItems = [...input.existingMealItems];
  const workouts = [...input.existingWorkouts];
  const existingMealIds = new Set(meals.map((m) => m.id));
  const existingWorkoutIds = new Set(workouts.map((w) => w.id));

  const appliedIds: string[] = [];
  let changedMeals = false;
  let changedWorkouts = false;

  for (const item of input.items) {
    if (!item.id.trim()) continue;

    if (item.kind === "meal_log") {
      if (!isValidMealPayload(item.payload)) continue;
      const mealId = `${MCP_MEAL_ID_PREFIX}${item.id}`;
      appliedIds.push(item.id);
      if (existingMealIds.has(mealId)) continue;

      let totalCal = 0;
      let totalProtein = 0;
      let totalCarbs = 0;
      let totalFat = 0;
      let totalFiber = 0;

      item.payload.items.forEach((rawItem, idx) => {
        totalCal += rawItem.calories;
        totalProtein += rawItem.protein;
        totalCarbs += rawItem.carbs;
        totalFat += rawItem.fat;
        totalFiber += rawItem.fiber ?? 0;
        const scale = 100 / rawItem.grams;
        const nutrients = emptyNutrients();
        if (rawItem.fiber !== undefined) {
          nutrients.carbs.fiber = round1(rawItem.fiber * scale);
        }
        mealItems.push({
          id: `${mealId}_item_${idx}`,
          mealId,
          foodIdentity: { source: "manual", id: `mcp:${item.id}:${idx}` },
          name: rawItem.name.trim(),
          grams: rawItem.grams,
          macrosPer100g: {
            calories: round1(rawItem.calories * scale),
            protein: round1(rawItem.protein * scale),
            carbs: round1(rawItem.carbs * scale),
            fat: round1(rawItem.fat * scale),
          },
          microsPer100g: zeroMicros(),
          nutrientsPer100g: nutrients,
        });
      });

      const totalNutrients = emptyNutrients();
      if (totalFiber > 0) totalNutrients.carbs.fiber = round1(totalFiber);
      meals.push({
        id: mealId,
        status: "done",
        name: item.payload.name.trim(),
        ...(item.payload.mealType ? { mealType: item.payload.mealType } : {}),
        totalMacros: {
          calories: round1(totalCal),
          protein: round1(totalProtein),
          carbs: round1(totalCarbs),
          fat: round1(totalFat),
        },
        totalMicros: zeroMicros(),
        totalNutrients,
        createdAt: item.payload.loggedAt,
        updatedAt: item.payload.loggedAt,
      });
      existingMealIds.add(mealId);
      changedMeals = true;
      continue;
    }

    // Handle workout_log entries.
    if (!isValidWorkoutPayload(item.payload)) continue;
      const workoutId = `${MCP_WORKOUT_ID_PREFIX}${item.id}`;
      appliedIds.push(item.id);
      if (existingWorkoutIds.has(workoutId)) continue;

      let volumeKg = 0;
      let totalSets = 0;
      let totalReps = 0;

      const exercises: WorkoutSessionExercise[] = item.payload.exercises.map((ex, exIdx) => {
        const sets: WorkoutSet[] = ex.sets.map((s, sIdx) => {
          volumeKg += s.weightKg * s.reps;
          totalSets++;
          totalReps += s.reps;
          return {
            id: `${workoutId}_e${exIdx}_s${sIdx}`,
            type: s.type ?? "normal",
            setNumber: sIdx + 1,
            weight: s.weightKg,
            reps: s.reps,
            completed: true,
            ...(s.rpe !== undefined ? { rpe: s.rpe } : {}),
          };
        });
        return {
          instanceId: `${workoutId}_e${exIdx}`,
          exerciseId: `mcp_${exIdx}`,
          exerciseName: ex.exerciseName.trim(),
          muscleGroup: ex.muscleGroup?.trim() || "General",
          equipment: ex.equipment?.trim() || "Other",
          restTimerSeconds: 90,
          sets,
        };
      });

      const durationSeconds = item.payload.durationSeconds ?? 0;
      workouts.push({
        id: workoutId,
        title: item.payload.title.trim(),
        startTime: item.payload.startedAt,
        endTime: item.payload.startedAt + durationSeconds * 1000,
        durationSeconds,
        ...(item.payload.notes ? { notes: item.payload.notes } : {}),
        ...(item.payload.rpe !== undefined ? { rpe: item.payload.rpe } : {}),
        exercises,
        volumeKg: round1(volumeKg),
        totalSets,
        totalReps,
      });
      existingWorkoutIds.add(workoutId);
      changedWorkouts = true;
  }

  return { meals, mealItems, workouts, appliedIds, changedMeals, changedWorkouts };
}

function readArray<T>(store: StorageLike, key: string): T[] {
  const raw = store.getString(key);
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

/** Merges pending MCP inbox items directly into MMKV storage and returns ack IDs. */
export function applyMcpInboxToStorage(
  store: StorageLike,
  items: readonly McpInboxItem[],
): string[] {
  if (items.length === 0) return [];
  const merged = mergeMcpInboxItems({
    items,
    existingMeals: readArray<Meal>(store, "meals"),
    existingMealItems: readArray<MealItem>(store, "meal_items"),
    existingWorkouts: readArray<WorkoutSession>(store, "workout_history"),
  });
  if (merged.changedMeals) {
    store.set("meals", JSON.stringify(merged.meals));
    store.set("meal_items", JSON.stringify(merged.mealItems));
  }
  if (merged.changedWorkouts) {
    store.set("workout_history", JSON.stringify(merged.workouts));
  }
  return merged.appliedIds;
}
