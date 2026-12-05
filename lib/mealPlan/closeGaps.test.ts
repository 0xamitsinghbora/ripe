import assert from "node:assert/strict";
import { test } from "node:test";
import { closeGaps } from "@/shared/plans/closeGaps";
import { dailyNutrientTargets, emptyNutrients } from "@/shared/plans/nutrients";

const targets = dailyNutrientTargets({ sex: "female", kcal: 1800 });

void test("closeGaps: fortified staples first, then supplements for what's left", () => {
  const n = emptyNutrients();
  n.vitA = 400; // short of 840
  n.vitD = 1; // short of 15
  n.iron = 27; // under 10% short of 29: no pill
  n.b12 = 1; // short of 2.5
  // 20 g of oil in the day's foods: +F oil adds vitamin A and D.
  const plan = closeGaps(n, targets, [{ name: "Cold-Pressed Mustard Oil", grams: 20 }], { fortified: true, saltGrams: 0 });
  const oil = plan.fortified.find((s) => s.staple === "oil");
  assert.ok(oil, "suggests +F oil");
  assert.ok(Math.abs((oil.adds.vitA ?? 0) - 120) < 1, `vitamin A ${oil.adds.vitA}`); // 6 µg/g x 20 g
  assert.ok(Math.abs((oil.adds.vitD ?? 0) - 2.2) < 0.01, `vitamin D ${oil.adds.vitD}`); // 0.11 µg/g x 20 g
  const keys = plan.supplements.map((s) => s.key);
  assert.ok(keys.includes("vitD") && keys.includes("b12") && keys.includes("vitA"));
  assert.ok(!keys.includes("iron"), "a small iron gap needs no pill");
  const vitD = plan.supplements.find((s) => s.key === "vitD");
  assert.ok(vitD && Math.abs(vitD.amount - (15 - 1 - 2.2)) < 0.01, "the supplement covers only what +F oil leaves");
  assert.ok(plan.supplements.find((s) => s.key === "vitA")?.askDoctor);
  assert.ok(keys.includes("omega3"), "no EPA or DHA at all");
});

void test("closeGaps offers no fortified staples where they aren't sold", () => {
  const n = emptyNutrients();
  const plan = closeGaps(n, targets, [{ name: "Cold-Pressed Mustard Oil", grams: 20 }], { fortified: false });
  assert.deepEqual(plan.fortified, []);
});
