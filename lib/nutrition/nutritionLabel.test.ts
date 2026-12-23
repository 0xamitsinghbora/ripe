import assert from "node:assert/strict";
import { test } from "node:test";
import { nutritionLabelToFood, ocrBoxesToLines, parseNutritionLabel, type OcrBox } from "../../shared/nutritionLabel";

void test("an FSSAI table with per-100 g and per-serve columns reads the per-100 g column", () => {
  const label = parseNutritionLabel([
    "NUTRITIONAL INFORMATION",
    "Serve size: 30 g",
    "Nutrient Per 100g Per serve (30g) %RDA*",
    "Energy (kcal) 512 154 8%",
    "Protein (g) 6.2 1.9",
    "Carbohydrate (g) 60.1 18.0",
    "of which Total Sugars (g) 25.4 7.6",
    "Added Sugars (g) 22.0 6.6 13%",
    "Total Fat (g) 27.3 8.2 12%",
    "Saturated Fat (g) 13,1 3.9 18%",
    "Trans Fat (g) 0.1 0.0",
    "Cholesterol (mg) 0 0",
    "Sodium (mg) 380 114 6%",
  ]);
  assert.ok(label);
  assert.equal(label.servingGrams, 30);
  assert.deepEqual(label.per100g, {
    kcal: 512,
    protein: 6.2,
    carbs: 60.1,
    fat: 27.3,
    sugar: 25.4,
    addedSugar: 22,
    saturatedFat: 13.1,
    transFat: 0.1,
    cholesterolMg: 0,
    sodiumMg: 380,
  });
});

void test("a per-serve-only label is scaled to per 100 g with the serve size", () => {
  const label = parseNutritionLabel([
    "Nutrition facts per serving",
    "Serving size 40g",
    "Energy 160 kcal",
    "Protein 4 g",
    "Carbohydrates 28 g",
    "Fat 3.6 g",
  ]);
  assert.ok(label);
  assert.equal(label.per100g.kcal, 400);
  assert.equal(label.per100g.protein, 10);
  assert.equal(label.per100g.carbs, 70);
  assert.equal(label.per100g.fat, 9);
});

void test("kJ-only energy is converted, and salt becomes sodium", () => {
  const label = parseNutritionLabel(["Per 100 g", "Energy (kJ) 1674", "Protein 10 g", "Carbohydrate 60 g", "Fat 8 g", "Salt 1.2 g"]);
  assert.ok(label);
  assert.equal(label.per100g.kcal, 400);
  assert.equal(label.per100g.sodiumMg, 471.6);
});

void test("energy printed as kJ and kcal on one row uses the kcal figure", () => {
  const label = parseNutritionLabel(["Per 100g", "Energy 2140 kJ / 512 kcal", "Protein 6 g", "Carbohydrate 60 g", "Fat 27 g"]);
  assert.equal(label?.per100g.kcal, 512);
});

void test("text that isn't a nutrition table, or impossible numbers, read as nothing", () => {
  assert.equal(parseNutritionLabel(["Best before 12 months", "MRP Rs 20", "Net wt 50 g"]), null);
  assert.equal(parseNutritionLabel([]), null);
  assert.equal(parseNutritionLabel(["Per 100 g", "Protein 80 g", "Carbohydrate 60 g", "Fat 30 g"]), null);
  assert.equal(parseNutritionLabel(["Per serve", "Energy 160 kcal", "Protein 4 g", "Fat 3 g"]), null, "per serve with no serve size");
});

void test("a label becomes a food with its nutrients per 100 g", () => {
  const label = parseNutritionLabel(["Per 100 g", "Energy 512 kcal", "Protein 6.2 g", "Carbohydrate 60.1 g", "Total fat 27.3 g", "Dietary fibre 2.1 g", "Sodium 380 mg"]);
  assert.ok(label);
  const food = nutritionLabelToFood(label, "Packaged food", "x1");
  assert.equal(food.identity.source, "manual");
  assert.equal(food.nutrients.energy, 512);
  assert.equal(food.nutrients.fiberTotalDietary, 2.1);
  assert.equal(food.nutrients.sodiumNa, 380);
  assert.deepEqual(food.macroNutrients, { protein: 6.2, fat: 27.3, carbs: 60.1 });
});

void test("OCR boxes on the same row join left to right; rows read top to bottom", () => {
  const box = (text: string, x: number, y: number): OcrBox => ({ text, score: 0.9, bbox: { x1: x, y1: y, x2: x + 50, y2: y + 20 } });
  const lines = ocrBoxesToLines([box("6.2", 200, 52), box("Energy (kcal)", 10, 10), box("Protein (g)", 10, 50), box("512", 200, 12), box("faint", 10, 90)].concat([{ ...box("x", 10, 200), score: 0.01 }]));
  assert.deepEqual(lines, ["Energy (kcal) 512", "Protein (g) 6.2", "faint"]);
});

void test("a per-100 ml table is marked as a drink", () => {
  const label = parseNutritionLabel([
    "Nutritional information per 100 ml",
    "Energy (kcal) 44",
    "Protein (g) 0",
    "Carbohydrate (g) 11",
    "Total Sugars (g) 11",
    "Total Fat (g) 0",
  ]);
  assert.ok(label);
  assert.equal(label.liquid, true);
  assert.equal(parseNutritionLabel(["Per 100 g", "Energy (kcal) 370", "Protein (g) 22", "Carbohydrate (g) 58", "Fat (g) 5"])?.liquid, undefined);
});
