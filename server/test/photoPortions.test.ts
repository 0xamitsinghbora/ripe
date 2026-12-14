import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { blendGrams, householdPortion, isBox, scaleGrams, UNIT_AGREEMENT, unitAgrees } from "../src/food/meal/photoPortions";

function householdGrams(...args: Parameters<typeof householdPortion>): number | undefined {
  return householdPortion(...args)?.grams;
}

describe("household units", () => {
  test("a unit weighs ml × density, the user's own container first", () => {
    assert.equal(householdGrams("katori", 1, "dal"), 153);
    assert.equal(householdGrams("katori", 1, "dal", { katori: 200 }), 204);
    assert.equal(householdGrams("ladle", 2, "rice"), 120);
    assert.equal(householdGrams("tsp", 2, "ghee"), 9);
    assert.equal(householdGrams("glass", 1, "lassi"), 263);
  });

  test("nonsense amounts are ignored", () => {
    assert.equal(householdGrams("katori", 0, "dal"), undefined);
    assert.equal(householdGrams("katori", 40, "dal"), undefined);
    assert.equal(householdGrams("katori", Number.NaN, "dal"), undefined);
  });

  test("a learned size scales standard vessels only; spoons and own containers keep theirs", () => {
    assert.equal(householdGrams("katori", 1, "dal", {}, { katori: 1.2 }), Math.round(153 * 1.2));
    assert.deepEqual(householdPortion("katori", 1, "dal", {}, { katori: 1.2 })?.portion, { unit: "katori", amount: 1, standardGrams: 153 });
    assert.equal(householdGrams("katori", 1, "dal", { katori: 200 }, { katori: 1.2 }), 204);
    assert.equal(householdPortion("katori", 1, "dal", { katori: 200 })?.portion, undefined);
    assert.equal(householdPortion("tsp", 2, "ghee")?.portion, undefined);
  });

  test("unit and gram guesses agree within the named factor either way", () => {
    assert.equal(UNIT_AGREEMENT, 2);
    assert.ok(unitAgrees(115, 180));
    assert.ok(unitAgrees(115, undefined));
    assert.ok(unitAgrees(200, 100));
    assert.ok(!unitAgrees(38, 400));
    assert.ok(!unitAgrees(400, 150));
  });
});

describe("plate as a ruler", () => {
  const thali = { kind: "thali" as const, box: [100, 100, 700, 900] as [number, number, number, number] };

  test("a heap of rice on a thali comes out at a normal portion", () => {
    const grams = scaleGrams({ name: "boiled rice", box: [300, 200, 550, 500] }, thali) ?? 0;
    assert.ok(grams > 100 && grams < 250, String(grams));
  });

  test("a bigger heap weighs more; the camera's squash is undone", () => {
    const small = scaleGrams({ name: "rice", box: [300, 200, 400, 300] }, thali) ?? 0;
    const big = scaleGrams({ name: "rice", box: [300, 200, 500, 400] }, thali) ?? 0;
    assert.ok(Math.abs(big / small - 4) < 0.2, `${small} → ${big}`);
    const topDown = { kind: "thali" as const, box: [100, 100, 900, 900] as [number, number, number, number] };
    assert.ok((scaleGrams({ name: "rice", box: [300, 200, 400, 300] }, topDown) ?? 0) < small);
  });

  test("foods that don't heap, and boxes that make no sense, measure nothing", () => {
    assert.equal(scaleGrams({ name: "dal", box: [300, 200, 550, 500] }, thali), undefined);
    assert.equal(scaleGrams({ name: "rice", box: [0, 0, 1000, 1000] }, { kind: "katori", box: [400, 400, 500, 500] }), undefined);
    assert.equal(isBox([10, 10, 5, 20]), false);
    assert.equal(isBox([0, 0, 1000, 1000]), true);
    assert.equal(isBox([0, 0, 1001, 10]), false);
  });

  test("the blend is the geometric mean, or whichever one there is", () => {
    assert.equal(blendGrams(400, 100), 200);
    assert.equal(blendGrams(undefined, 100), 100);
    assert.equal(blendGrams(150, undefined), 150);
  });
});
