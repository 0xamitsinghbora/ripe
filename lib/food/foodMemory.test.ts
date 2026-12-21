import assert from "node:assert/strict";
import { test } from "node:test";
import { DAY_MS } from "@/shared/math";
import {
  buildBanditContext,
  emptyFoodMemory,
  foodPreferencesFromHistory,
  MAX_PORTIONS,
  MAX_UNIT_CORRECTIONS,
  memoryContext,
  unitScale,
  withPlanOutcomes,
  withoutPlanOutcome,
  withPortion,
  withRename,
  withToggleAutopilotStaple,
  withUnitCorrection,
} from "./foodMemory";

void test("renames are keyed case-insensitively and renaming back forgets them", () => {
  let memory = withRename(emptyFoodMemory(), "Paneer Butter Masala", "shahi paneer", 1);
  assert.deepEqual(memoryContext(memory).renames, { "paneer butter masala": "shahi paneer" });
  memory = withRename(memory, "shahi paneer", "Paneer butter masala", 2);
  assert.equal(memoryContext(memory).renames, undefined);
});

void test("the latest amount of a food is its usual portion; nonsense amounts are ignored", () => {
  let memory = withPortion(emptyFoodMemory(), "Oats, cooked", 60, 1);
  memory = withPortion(memory, "oats, cooked", 80, 2);
  memory = withPortion(memory, "oats, cooked", 0, 3);
  memory = withPortion(memory, "oats, cooked", 99999, 4);
  assert.deepEqual(memoryContext(memory).portions, { "oats, cooked": 80 });
});

void test("memory keeps only the newest entries", () => {
  let memory = emptyFoodMemory();
  for (let i = 0; i < MAX_PORTIONS + 5; i++) memory = withPortion(memory, `food ${String(i)}`, 100, i);
  const portions = memoryContext(memory).portions ?? {};
  assert.equal(Object.keys(portions).length, MAX_PORTIONS);
  assert.ok(!("food 0" in portions));
  assert.ok(`food ${String(MAX_PORTIONS + 4)}` in portions);
});

void test("a vessel's size is learned after three corrections, as their median", () => {
  const fix = (memory: ReturnType<typeof emptyFoodMemory>, itemId: string, grams: number) =>
    withUnitCorrection(memory, { unit: "katori", itemId, grams, standardGrams: 150 }, 1);
  let memory = fix(emptyFoodMemory(), "a", 200);
  memory = fix(memory, "b", 190);
  assert.deepEqual(unitScale(memory), {}, "two corrections aren't enough");
  assert.equal(memoryContext(memory).unitScale, undefined);
  memory = fix(memory, "c", 300);
  assert.deepEqual(unitScale(memory), { katori: 1.33 });
  assert.deepEqual(memoryContext(memory).unitScale, { katori: 1.33 });
  // Editing the same item again replaces its reading.
  memory = fix(memory, "c", 180);
  assert.equal(memory.units.katori?.length, 3);
  assert.deepEqual(unitScale(memory), { katori: 1.27 });
});

void test("a learned vessel stays within half and double, and wild edits don't count", () => {
  let memory = emptyFoodMemory();
  for (const id of ["a", "b", "c"]) memory = withUnitCorrection(memory, { unit: "glass", itemId: id, grams: 500, standardGrams: 150 }, 1);
  assert.deepEqual(unitScale(memory), { glass: 2 });
  const wild = withUnitCorrection(memory, { unit: "glass", itemId: "d", grams: 2000, standardGrams: 150 }, 1);
  assert.equal(wild, memory);
  for (let i = 0; i < 30; i++) memory = withUnitCorrection(memory, { unit: "glass", itemId: String(i), grams: 150, standardGrams: 150 }, i);
  assert.equal(memory.units.glass?.length, MAX_UNIT_CORRECTIONS);
  assert.deepEqual(unitScale(memory), { glass: 1 });
});

void test("swaps, eats, skips and off-plan logs derive clamped preference weights", () => {
  let memory = emptyFoodMemory();
  memory = withPlanOutcomes(memory, ["Rava Upma with Vegetables"], "swappedOut", 1);
  memory = withPlanOutcomes(memory, ["Rava Upma with Vegetables"], "swappedOut", 2);
  memory = withPlanOutcomes(memory, ["Rava Upma with Vegetables"], "swappedOut", 3);
  memory = withPlanOutcomes(memory, ["Vegetable Poha with Peanuts"], "eaten", 4);
  const prefs = foodPreferencesFromHistory(
    memory,
    new Map([
      ["masala vegetable oats khichdi", 4],
      ["banana", 1],
    ]),
  );
  assert.equal(prefs["rava upma with vegetables"], -1);
  assert.equal(prefs["vegetable poha with peanuts"], 0.2);
  assert.equal(prefs["masala vegetable oats khichdi"], 0.45);
  assert.equal(prefs.banana, undefined, "one-off log does not boost");
});

void test("30-day silent boredom cooldown, tag down-weighting, recency & Autopilot Staples", () => {
  const day0 = 1_700_000_000_000;
  let memory = emptyFoodMemory();
  // Two swaps trigger automatic 30d boredom cooldown + flavor/texture tag suppression.
  memory = withPlanOutcomes(memory, ["Rava Upma"], "swappedOut", day0, ["salty", "soft"]);
  memory = withPlanOutcomes(memory, ["Rava Upma"], "swappedOut", day0 + DAY_MS, ["salty", "soft"]);
  memory = withPlanOutcomes(memory, ["Masala Poha"], "eaten", day0 + DAY_MS);
  memory = withToggleAutopilotStaple(memory, "Moong Dal Khichdi");
  memory = withPlanOutcomes(memory, ["Moong Dal Khichdi"], "eaten", day0 + 2 * DAY_MS);

  const bandit = buildBanditContext(memory, day0 + 5 * DAY_MS, ["palak paneer"]);
  assert.ok(bandit);
  assert.ok(bandit.boredomCooldowns?.includes("rava upma"));
  assert.ok((bandit.suppressedTags?.salty ?? 0) < 0);
  assert.equal(bandit.recentDaysAgo?.["masala poha"], 4);
  assert.ok(bandit.autopilotStaples?.includes("moong dal khichdi"));
  assert.equal(bandit.totalExposures, 2);
  assert.deepEqual(bandit.newThisWeekFoods, ["palak paneer"]);

  // After 31 days boredom cooldown clears automatically.
  const expired = buildBanditContext(memory, day0 + 32 * DAY_MS);
  assert.equal(expired?.boredomCooldowns, undefined);
});

void test("withoutPlanOutcome reverts preference, exposure, and matching recentDishes on Undo", () => {
  const t1 = 1_700_000_000_000;
  const t2 = t1 + DAY_MS;
  let memory = emptyFoodMemory();
  memory = withPlanOutcomes(memory, ["Masala Poha"], "eaten", t1);
  memory = withoutPlanOutcome(memory, ["Masala Poha"], "eaten", t1);
  assert.deepEqual(memory.preferences, {});
  assert.deepEqual(memory.exposures, {});
  assert.deepEqual(memory.recentDishes, {});

  memory = withPlanOutcomes(memory, ["Dal Tadka"], "eaten", t1);
  memory = withPlanOutcomes(memory, ["Dal Tadka"], "eaten", t2);
  memory = withoutPlanOutcome(memory, ["Dal Tadka"], "eaten", t2);
  assert.equal(memory.preferences?.["dal tadka"]?.score, 0.2);
  assert.equal(memory.exposures?.["dal tadka"], 1);
  assert.equal(memory.recentDishes?.["dal tadka"], undefined);
});
