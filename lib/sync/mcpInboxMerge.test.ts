import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { McpInboxItem } from "@/shared/mcp";
import type { Meal, MealItem } from "@/shared/domain";
import { emptyNutrients, zeroMicros } from "@/shared/nutrition/nutrientShape";
import type { StorageLike } from "../storage/types";
import type { WorkoutSession } from "../workout/sessionTypes";
import { applyMcpInboxToStorage, mergeMcpInboxItems } from "./mcpInboxMerge";

function memoryStorage(): StorageLike & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getString: (k) => data.get(k),
    getNumber: (k) => {
      const v = data.get(k);
      if (v === undefined) return undefined;
      const n = Number(v);
      return Number.isFinite(n) ? n : undefined;
    },
    set: (k, v) => {
      data.set(k, String(v));
    },
    delete: (k) => {
      data.delete(k);
    },
  };
}

describe("mcpInboxMerge", () => {
  const mealInbox: McpInboxItem = {
    id: "11111111-1111-4111-8111-111111111111",
    kind: "meal_log",
    idempotencyKey: "meal-key-1",
    sourceHost: "chatgpt",
    status: "pending",
    createdAt: "2026-12-25T08:00:00.000Z",
    payload: {
      name: "Dal Rice Bowl",
      mealType: "lunch",
      loggedAt: 1_766_649_600_000,
      items: [
        { name: "Cooked Dal", grams: 200, calories: 220, protein: 14, carbs: 32, fat: 4, fiber: 6 },
        { name: "Steamed Rice", grams: 150, calories: 195, protein: 4, carbs: 42, fat: 0.5 },
      ],
    },
  };

  const workoutInbox: McpInboxItem = {
    id: "22222222-2222-4222-8222-222222222222",
    kind: "workout_log",
    idempotencyKey: "workout-key-1",
    sourceHost: "gemini",
    status: "pending",
    createdAt: "2026-12-25T10:00:00.000Z",
    payload: {
      title: "Upper Body",
      startedAt: 1_766_656_800_000,
      durationSeconds: 2700,
      rpe: 7,
      exercises: [
        {
          exerciseName: "Bench Press",
          muscleGroup: "Chest",
          equipment: "Barbell",
          sets: [
            { reps: 8, weightKg: 60 },
            { reps: 8, weightKg: 65, rpe: 8 },
          ],
        },
      ],
    },
  };

  it("merges meal and workout items alongside existing offline entries", () => {
    const existingMeal: Meal = {
      id: "local_1",
      status: "done",
      name: "Offline Oats",
      totalMacros: { calories: 300, protein: 12, carbs: 48, fat: 6 },
      totalMicros: zeroMicros(),
      totalNutrients: emptyNutrients(),
      createdAt: 1_766_630_000_000,
      updatedAt: 1_766_630_000_000,
    };
    const existingItem: MealItem = {
      id: "local_item_1",
      mealId: "local_1",
      foodIdentity: { source: "manual", id: "oats" },
      name: "Oats",
      grams: 80,
      macrosPer100g: { calories: 375, protein: 15, carbs: 60, fat: 7.5 },
      microsPer100g: zeroMicros(),
      nutrientsPer100g: emptyNutrients(),
    };
    const existingWorkout: WorkoutSession = {
      id: "local_w_1",
      title: "Morning Run",
      startTime: 1_766_620_000_000,
      durationSeconds: 1800,
      exercises: [],
      volumeKg: 0,
      totalSets: 0,
      totalReps: 0,
    };

    const out = mergeMcpInboxItems({
      items: [mealInbox, workoutInbox],
      existingMeals: [existingMeal],
      existingMealItems: [existingItem],
      existingWorkouts: [existingWorkout],
    });

    assert.equal(out.changedMeals, true);
    assert.equal(out.changedWorkouts, true);
    assert.deepEqual(out.appliedIds, [mealInbox.id, workoutInbox.id]);
    assert.equal(out.meals.length, 2);
    assert.equal(out.meals[0]?.id, "local_1");
    assert.equal(out.meals[1]?.id, `mcp_${mealInbox.id}`);
    assert.equal(out.meals[1]?.totalMacros?.calories, 415);
    assert.equal(out.meals[1]?.totalNutrients?.carbs.fiber, 6);
    assert.equal(out.mealItems.length, 3);
    assert.equal(out.workouts.length, 2);
    assert.equal(out.workouts[1]?.volumeKg, 1000);
    assert.equal(out.workouts[1]?.totalSets, 2);
    assert.equal(out.workouts[1]?.totalReps, 16);
  });

  it("is strictly idempotent on duplicate inbox pulls", () => {
    const first = mergeMcpInboxItems({
      items: [mealInbox, workoutInbox],
      existingMeals: [],
      existingMealItems: [],
      existingWorkouts: [],
    });
    const second = mergeMcpInboxItems({
      items: [mealInbox, workoutInbox],
      existingMeals: first.meals,
      existingMealItems: first.mealItems,
      existingWorkouts: first.workouts,
    });

    assert.equal(second.changedMeals, false);
    assert.equal(second.changedWorkouts, false);
    assert.equal(second.meals.length, 1);
    assert.equal(second.mealItems.length, 2);
    assert.equal(second.workouts.length, 1);
    assert.deepEqual(second.appliedIds, [mealInbox.id, workoutInbox.id]);
  });

  it("skips malformed payloads without throwing", () => {
    const badMeal = {
      ...mealInbox,
      id: "bad-meal",
      payload: { name: "", loggedAt: 0, items: [] },
    } as unknown as McpInboxItem;
    const badWorkout = {
      ...workoutInbox,
      id: "bad-workout",
      payload: { title: "Empty", startedAt: 123, exercises: [] },
    } as unknown as McpInboxItem;

    const out = mergeMcpInboxItems({
      items: [badMeal, badWorkout, mealInbox],
      existingMeals: [],
      existingMealItems: [],
      existingWorkouts: [],
    });

    assert.deepEqual(out.appliedIds, [mealInbox.id]);
    assert.equal(out.meals.length, 1);
    assert.equal(out.workouts.length, 0);
  });

  it("persists merged items into StorageLike via applyMcpInboxToStorage", () => {
    const store = memoryStorage();
    const ids = applyMcpInboxToStorage(store, [mealInbox]);
    assert.deepEqual(ids, [mealInbox.id]);
    const savedMeals = JSON.parse(store.getString("meals") ?? "[]") as Meal[];
    assert.equal(savedMeals.length, 1);
    assert.equal(savedMeals[0]?.name, "Dal Rice Bowl");
    // Second pass keeps meals intact and avoids unnecessary rewrites.
    const secondIds = applyMcpInboxToStorage(store, [mealInbox]);
    assert.deepEqual(secondIds, [mealInbox.id]);
  });
});
