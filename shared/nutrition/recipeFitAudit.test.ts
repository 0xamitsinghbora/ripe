import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { auditRecipeFit } from "./recipeFitAudit";

describe("auditRecipeFit", () => {
  it("flags allergen and vegetarian conflicts with customize suggestions", () => {
    const res = auditRecipeFit({
      name: "Peanut Chicken Noodles",
      ingredientNames: ["chicken breast", "peanut sauce", "noodles"],
      calories: 650,
      macros: { protein: 30, carbs: 60, fat: 32 },
      dietaryPreference: "vegetarian",
      allergies: ["peanut"],
      goal: "lose",
      dailyCalories: 1700,
    });
    assert.equal(res.verdict, "not_recommended");
    assert.ok(res.flags.some((f) => f.id === "allergen-peanut"));
    assert.ok(res.flags.some((f) => f.id === "diet-veg"));
    assert.ok(res.suggestions.some((s) => s.preset === "veg_swap"));
  });

  it("flags low protein and offers boost protein preset", () => {
    const res = auditRecipeFit({
      name: "Aloo Paratha",
      ingredientNames: ["wheat flour", "potato", "butter"],
      calories: 480,
      macros: { protein: 9, carbs: 62, fat: 22 },
      goal: "maintain",
      dietaryPreference: "vegetarian",
      dailyCalories: 2000,
    });
    assert.equal(res.verdict, "customize");
    assert.ok(res.flags.some((f) => f.id === "protein-low"));
    assert.ok(res.suggestions.some((s) => s.preset === "higher_protein"));
  });

  it("returns good_fit when diet, calories, and protein align", () => {
    const res = auditRecipeFit({
      name: "Paneer Tikka Bowl",
      ingredientNames: ["paneer", "curd", "bell pepper"],
      calories: 460,
      macros: { protein: 34, carbs: 28, fat: 22 },
      goal: "lose",
      dietaryPreference: "vegetarian",
      dailyCalories: 1800,
    });
    assert.equal(res.verdict, "good_fit");
    assert.equal(res.flags.length, 0);
  });
});
