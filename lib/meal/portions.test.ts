import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { handyMeasures, sizedFood, sizeOf, sizeOptions } from "./portions";

describe("portions", () => {
  it("knows flat breads, and leaves dishes named after them alone", () => {
    assert.equal(sizedFood("Roti")?.key, "roti");
    assert.equal(sizedFood("Chapati")?.key, "roti");
    assert.equal(sizedFood("Aloo paratha")?.key, "paratha");
    assert.equal(sizedFood("Dal tadka"), null);
    assert.equal(sizedFood("Idli"), null);
  });

  it("weighs the sizes by area, medium as the app counts it", () => {
    assert.deepEqual(
      sizeOptions("Roti").map((o) => [o.size, o.cm, o.grams]),
      [
        ["small", 15, 28],
        ["medium", 18, 40],
        ["large", 22, 60],
      ],
    );
  });

  it("reads a weight back as a count and a size", () => {
    assert.deepEqual(sizeOf("Roti", 80), { size: "medium", count: 2 });
    assert.deepEqual(sizeOf("Roti", 56), { size: "small", count: 2 });
    assert.deepEqual(sizeOf("Roti", 60), { size: "large", count: 1 });
    // 120 g is three medium or two large: the size used before wins.
    assert.deepEqual(sizeOf("Roti", 120), { size: "medium", count: 3 });
    assert.deepEqual(sizeOf("Roti", 120, "large"), { size: "large", count: 2 });
  });

  it("offers kitchen measures for what is weighed or poured", () => {
    assert.deepEqual(handyMeasures("Dal tadka").map((m) => [m.key, m.amount]), [
      ["katori", "about 150 g"],
      ["palm", "about 100 g"],
      ["tbsp", "about 15 g"],
    ]);
    assert.deepEqual(handyMeasures("Poha").map((m) => [m.key, m.amount]), [
      ["katori", "about 150 g"],
      ["tbsp", "about 15 g"],
    ]);
    assert.deepEqual(handyMeasures("Milk").map((m) => [m.key, m.grams]), [["glass", 258], ["katori", 155], ["tbsp", 15]]);
    assert.deepEqual(handyMeasures("Roti"), []);
  });
});
