import assert from "node:assert/strict";
import { test } from "node:test";
import { matchFoods, nameSimilarity, readPlate, scorePhoto, summarize, type Plate } from "../scripts/eval-photos/score";

const plate: Plate = {
  id: "dal-chawal-01",
  cuisine: "north",
  photos: ["top.jpg"],
  foods: [
    { name: "Dal tadka", grams: 180, container: "katori" },
    { name: "Steamed rice", aliases: ["chawal"], grams: 200, kcal: 260 },
    { name: "Cucumber salad", grams: 50 },
  ],
};

void test("weighed foods pair with the most alike reported names, each once (ISS-052)", () => {
  assert.ok(nameSimilarity("Dal Tadka", "Yellow dal tadka") > nameSimilarity("Dal Tadka", "Dal makhani"));
  const { pairs, extra } = matchFoods(plate.foods, [
    { name: "Plain chawal", grams: 230, kcal: 300 },
    { name: "Yellow Dal Tadka", grams: 150, kcal: 180 },
    { name: "Papad", grams: 10, kcal: 40 },
  ]);
  assert.deepEqual(new Map(pairs), new Map([[0, 1], [1, 0]]));
  assert.deepEqual(extra, [2]);
});

void test("errors per food and per plate, with misses and extras counted", () => {
  const score = scorePhoto(plate, [
    { name: "Plain chawal", grams: 230, kcal: 300 },
    { name: "Yellow Dal Tadka", grams: 150, kcal: 180 },
    { name: "Papad", grams: 10, kcal: 40 },
  ]);
  const dal = score.foods[0];
  // No weighed kcal: true kcal uses the pipeline's own 1.2 kcal/g, so only the portion counts.
  assert.equal(dal.kcalDerived, true);
  assert.equal(dal.trueKcal, 216);
  assert.equal(score.foods[2].found, undefined);
  // Found 230 + 150 + 10 = 390 g against 430 g weighed.
  assert.ok(Math.abs(score.gramsError - 40 / 430) < 1e-9);

  const summary = summarize([score]);
  assert.equal(summary.photos, 1);
  assert.ok(Math.abs(summary.missedShare - 1 / 3) < 1e-9);
  assert.equal(summary.extrasPerPhoto, 1);
  // Dal 30/180, rice 30/200: mean of the two found foods.
  assert.ok(Math.abs(summary.foodGrams.mean - (30 / 180 + 30 / 200) / 2) < 1e-9);
});

void test("a broken ground-truth file says what is wrong", () => {
  assert.throws(() => readPlate({ ...plate, foods: [{ name: "Dal", grams: 0 }] }, "plates/x"), /grams must be a positive number/);
  assert.throws(() => readPlate({ ...plate, photos: [] }, "plates/x"), /photos/);
  assert.equal(readPlate(plate, "plates/x").id, "dal-chawal-01");
});
