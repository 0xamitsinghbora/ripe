import assert from "node:assert/strict";
import { test } from "node:test";
import { normalizeSkinConcerns, SKIN_CONCERNS, type SkinConcern } from "../domain";
import { isLiquidMilkFood, SKIN_CONCERN_COPY, skinFoodFocus } from "./skinFood";
import { shouldMentionPcosForAcne, SKIN_COACH_RULES, SKIN_DERM_LINE } from "./skinSafety";

void test("normalizeSkinConcerns drops unknowns, dedupes, and keeps canonical order", () => {
  assert.deepEqual(normalizeSkinConcerns(undefined), []);
  assert.deepEqual(normalizeSkinConcerns([]), []);
  assert.deepEqual(normalizeSkinConcerns("acne"), []);
  assert.deepEqual(normalizeSkinConcerns(["sensitive", "bogus", "acne", "acne", 42]), ["acne", "sensitive"]);
});

void test("every concern has label and subtitle copy", () => {
  for (const concern of SKIN_CONCERNS) {
    assert.ok(SKIN_CONCERN_COPY[concern].label.length > 0);
    assert.ok(SKIN_CONCERN_COPY[concern].subtitle.length > 0);
  }
});

void test("empty and undefined concerns make no food changes", () => {
  for (const input of [undefined, [] as SkinConcern[]]) {
    const focus = skinFoodFocus(input);
    assert.equal(focus.lowGi, false);
    assert.equal(focus.milkSoftPenalty, false);
    assert.deepEqual(focus.boostMicros, []);
    assert.deepEqual(focus.reasons, []);
  }
});

void test("each concern maps to its exact food focus", () => {
  assert.equal(skinFoodFocus(["acne"]).lowGi, true);
  assert.equal(skinFoodFocus(["acne"]).milkSoftPenalty, true);
  assert.deepEqual(skinFoodFocus(["acne"]).boostMicros, ["zinc", "omega3"]);

  assert.equal(skinFoodFocus(["oily"]).lowGi, true);
  assert.equal(skinFoodFocus(["oily"]).milkSoftPenalty, false);
  assert.deepEqual(skinFoodFocus(["oily"]).boostMicros, ["zinc"]);

  assert.equal(skinFoodFocus(["dry"]).lowGi, false);
  assert.equal(skinFoodFocus(["dry"]).milkSoftPenalty, false);
  assert.deepEqual(skinFoodFocus(["dry"]).boostMicros, ["omega3", "vitaminE"]);

  assert.equal(skinFoodFocus(["dull"]).lowGi, false);
  assert.deepEqual(skinFoodFocus(["dull"]).boostMicros, ["vitaminC", "vitaminA"]);

  assert.equal(skinFoodFocus(["pigmentation"]).lowGi, false);
  assert.deepEqual(skinFoodFocus(["pigmentation"]).boostMicros, ["vitaminC"]);
  assert.match(skinFoodFocus(["pigmentation"]).reasons.join(" "), /sunscreen/i);

  const sensitive = skinFoodFocus(["sensitive"]);
  assert.equal(sensitive.lowGi, false);
  assert.equal(sensitive.milkSoftPenalty, false);
  assert.deepEqual(sensitive.boostMicros, []);
});

void test("isLiquidMilkFood matches liquid milk only, never paneer, curd, dahi, cheese or plant milk", () => {
  assert.equal(isLiquidMilkFood("Toned Milk (Glass)"), true);
  assert.equal(isLiquidMilkFood("Overnight Oats Soaked in Milk"), true);
  assert.equal(isLiquidMilkFood("Sattu Shake (Roasted Gram with Milk)"), true);

  assert.equal(isLiquidMilkFood("Skimmed-Milk Paneer Tikka (Grilled)"), false);
  assert.equal(isLiquidMilkFood("Fresh Homemade Dahi (Curd)"), false);
  assert.equal(isLiquidMilkFood("Hung Curd (Low-Fat Chakka)"), false);
  assert.equal(isLiquidMilkFood("Curd Rice (Thayir Sadam)"), false);
  assert.equal(isLiquidMilkFood("Palak Paneer (Spinach Cottage Cheese)"), false);
  assert.equal(isLiquidMilkFood("Cheddar Cheese Slice"), false);
  assert.equal(isLiquidMilkFood("Masala Chai (Less Sugar)"), false);
  assert.equal(isLiquidMilkFood("Spiced Chaas (Mint-Jeera Buttermilk)"), false);
  assert.equal(isLiquidMilkFood("Unsweetened Almond Milk"), false);
  assert.equal(isLiquidMilkFood("Oat Milk"), false);
});

void test("combined concerns cap reasons at 4 and never use forbidden promises", () => {
  const focus = skinFoodFocus(SKIN_CONCERNS);
  assert.ok(focus.reasons.length <= 4);
  const all = focus.reasons.join(" ");
  assert.doesNotMatch(all, /clear skin in \d+|bad for skin|cut out/i);
});

void test("skin safety helpers and PCOS note rule", () => {
  assert.match(SKIN_DERM_LINE, /dermatologist/i);
  assert.match(SKIN_DERM_LINE, /3 months/i);
  assert.ok(SKIN_COACH_RULES.some((rule) => /dermatologist/i.test(rule)));
  assert.equal(shouldMentionPcosForAcne({ skinConcerns: ["acne"], sex: "female", lifestyleConditions: [] }), true);
  assert.equal(shouldMentionPcosForAcne({ skinConcerns: ["acne"], sex: "female", lifestyleConditions: ["pcos"] }), false);
  assert.equal(shouldMentionPcosForAcne({ skinConcerns: ["acne"], sex: "male", lifestyleConditions: [] }), false);
  assert.equal(shouldMentionPcosForAcne({ skinConcerns: ["oily"], sex: "female", lifestyleConditions: [] }), false);
});
