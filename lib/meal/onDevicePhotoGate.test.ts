import assert from "node:assert/strict";
import { describe, test } from "node:test";
import type { BarcodeProduct } from "@/shared/barcode";
import type { OcrBox } from "@/shared/nutritionLabel";
import { tryOnDevicePhotoAnalysis } from "./onDevicePhotoGate";

const box = (text: string, x: number, y: number): OcrBox => ({
  text,
  score: 0.95,
  bbox: { x1: x, y1: y, x2: x + 60, y2: y + 18 },
});

function sampleProduct(overrides: Partial<BarcodeProduct> = {}): BarcodeProduct {
  return {
    barcode: "8901262010016",
    name: "Amul Gold Milk",
    fullName: "Amul - Amul Gold Milk",
    servingSize: "200 g",
    servingGrams: 200,
    macrosPer100g: { protein: 3.1, carbs: 4.8, fat: 3.2 },
    macrosPerServing: { protein: 6.2, carbs: 9.6, fat: 6.4 },
    nutrients: {},
    caloriesPer100g: 60,
    caloriesPerServing: 120,
    cachedAt: 1_700_000_000_000,
    ...overrides,
  };
}

describe("on-device meal photo gate", () => {
  test("resolves a photographed retail barcode before OCR or Gemini Vision", async () => {
    let ocrCalled = 0;
    const match = await tryOnDevicePhotoAnalysis("file:///tmp/milk-pack.jpg", "en-IN", {
      scanBarcodes: () => Promise.resolve(["8901-2620-10016"]),
      lookupBarcode: () => Promise.resolve(sampleProduct()),
      runOcr: () => {
        ocrCalled++;
        return Promise.resolve([]);
      },
    });

    assert.ok(match);
    assert.equal(match.kind, "barcode");
    assert.equal(match.name, "Amul Gold Milk");
    assert.equal(match.items[0]?.grams, 200);
    assert.equal(ocrCalled, 0);
  });

  test("falls through to on-device OCR nutrition label when barcode lacks nutrition", async () => {
    const labelBoxes: OcrBox[] = [
      box("Nutrition Facts", 10, 10),
      box("Per 100g", 150, 10),
      box("Energy", 10, 40),
      box("414 kcal", 150, 40),
      box("Protein", 10, 70),
      box("12 g", 150, 70),
      box("Carbohydrate", 10, 100),
      box("60 g", 150, 100),
      box("Total Fat", 10, 130),
      box("14 g", 150, 130),
    ];

    const match = await tryOnDevicePhotoAnalysis("file:///tmp/label.jpg", "en-IN", {
      scanBarcodes: () => Promise.resolve(["8901262010016"]),
      lookupBarcode: () => Promise.resolve(sampleProduct({ noNutrition: true, name: "Roasted Almonds" })),
      runOcr: () => Promise.resolve(labelBoxes),
    });

    assert.ok(match);
    assert.equal(match.kind, "label");
    assert.equal(match.name, "Roasted Almonds");
    assert.equal(match.items[0]?.macrosPer100g.calories, 414);
    assert.equal(match.items[0]?.macrosPer100g.protein, 12);
  });

  test("returns null for ordinary food plates so server Gemini Vision handles them", async () => {
    const match = await tryOnDevicePhotoAnalysis("file:///tmp/thali.jpg", "en-IN", {
      scanBarcodes: () => Promise.resolve([]),
      runOcr: () => Promise.resolve([box("Dinner", 10, 10)]),
    });
    assert.equal(match, null);
  });
});
