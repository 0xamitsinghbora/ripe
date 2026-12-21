import assert from "node:assert/strict";
import { test } from "node:test";
import { microGapsForDay, planTargetGapNote, proteinGap, proteinGapNote } from "./proteinGap";

void test("a real protein shortfall is reported; small misses are not", () => {
  assert.equal(proteinGap(84, 101), 17);
  assert.equal(proteinGap(67.9, 90), 22);
  assert.equal(proteinGap(116, 119), null);
  assert.equal(proteinGap(95, 101), null);
  assert.equal(proteinGap(120, 110), null);
  assert.equal(proteinGap(0, 0), null);
});

void test("proteinGapNote gives clear, diet- and travel-aware guidance without jargon", () => {
  assert.equal(
    proteinGapNote({ have: 95, target: 101, mealCount: 3, diet: "vegetarian" }),
    undefined,
  );
  const travelVeg = proteinGapNote({
    have: 84,
    target: 101,
    mealCount: 3,
    diet: "vegetarian",
    noKitchen: true,
  });
  assert.ok(travelVeg?.includes("84 g") && travelVeg.includes("101 g") && travelVeg.includes("17 g short"));
  assert.ok(travelVeg && !/katori|dal|close the gap/i.test(travelVeg));

  const emptyDay = proteinGapNote({ have: 0, target: 100, mealCount: 0, diet: "vegetarian" });
  assert.ok(emptyDay?.includes("Regenerate plan"));
});

void test("flags iron and B12 shortfalls on tight-budget vegetarian plans", () => {
  const gaps = microGapsForDay("vegetarian", {
    fiber: 22,
    fiberTarget: 28,
    probiotics: ["curd"],
    prebiotics: ["oats"],
    richIn: [],
    energyDensity: 1.4,
    nutrients: { iron: 12.4, b12: 1.1 } as never,
    nutrientTargets: { iron: { min: 29 }, b12: { min: 2.5 } },
  });
  assert.deepEqual(gaps.ironGap, { have: 12.4, target: 29 });
  assert.deepEqual(gaps.vegB12Gap, { have: 1.1, target: 2.5 });
  assert.equal(gaps.veganB12Target, undefined);

  const ok = microGapsForDay("vegetarian", {
    fiber: 25,
    fiberTarget: 28,
    probiotics: ["curd"],
    prebiotics: ["oats"],
    richIn: [],
    energyDensity: 1.4,
    nutrients: { iron: 27, b12: 2.4 } as never,
    nutrientTargets: { iron: { min: 29 }, b12: { min: 2.5 } },
  });
  assert.deepEqual(ok, {});
});

void test("planTargetGapNote flags meaningful calorie or carb misses only", () => {
  assert.equal(planTargetGapNote({ totalKcal: 2000, targetKcal: 2081 }), undefined);
  assert.equal(planTargetGapNote({ totalKcal: 1919, targetKcal: 2081 })?.includes("1,919 kcal"), true);
  assert.equal(planTargetGapNote({ totalKcal: 1919, targetKcal: 2081 })?.includes("162 kcal under"), true);
  assert.equal(planTargetGapNote({ totalKcal: 2050, targetKcal: 2081, carbs: 245, targetCarbs: 297 })?.includes("52 g short"), true);
  assert.equal(planTargetGapNote({ totalKcal: 2050, targetKcal: 2081, carbs: 280, targetCarbs: 297 }), undefined);
  assert.equal(planTargetGapNote({ totalKcal: 2000, targetKcal: 0 }), undefined);
});
