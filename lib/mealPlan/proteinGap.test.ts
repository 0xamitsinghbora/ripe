import assert from "node:assert/strict";
import { test } from "node:test";
import { microGapsForDay, proteinGap } from "./proteinGap";

void test("a real protein shortfall is reported; small misses are not (ISS-027)", () => {
  assert.equal(proteinGap(84, 101), 17);
  assert.equal(proteinGap(67.9, 90), 22);
  assert.equal(proteinGap(116, 119), null);
  assert.equal(proteinGap(95, 101), null);
  assert.equal(proteinGap(120, 110), null);
  assert.equal(proteinGap(0, 0), null);
});

void test("ISS-099 (TC-X-13): flags iron and B12 shortfalls on tight-budget vegetarian plans", () => {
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
