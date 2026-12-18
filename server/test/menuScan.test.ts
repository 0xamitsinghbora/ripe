import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { menuScanUserPrompt, readMenuScan } from "../src/ai/menuScan";

describe("menu scan", () => {
  test("keeps well-formed picks, rounds and orders ranges", () => {
    const out = readMenuScan({
      picks: [
        { name: " Tandoori chicken ", portion: "6 pieces", kcalMin: 418, kcalMax: 362, proteinG: 45.4, reason: "45 g protein", box: [10, 20, 30, 40] },
        { name: "", kcalMin: 100, kcalMax: 200 },
        { name: "Mystery", kcalMin: 0, kcalMax: 200 },
        { name: "Dal tadka", kcalMin: 250, kcalMax: 320, reason: "Pairs well with 1 roti", box: [1, 2, 3] },
      ],
      note: "Butter chicken fits too, at about 700 kcal; skip the naan.",
    });
    assert.deepEqual(out, {
      picks: [
        { name: "Tandoori chicken", portion: "6 pieces", kcalMin: 360, kcalMax: 420, proteinG: 45, reason: "45 g protein", box: [10, 20, 30, 40] },
        { name: "Dal tadka", portion: "1 serving", kcalMin: 250, kcalMax: 320, reason: "Pairs well with 1 roti" },
      ],
      note: "Butter chicken fits too, at about 700 kcal; skip the naan.",
    });
  });

  test("keeps at most 3 and survives junk", () => {
    const many = Array.from({ length: 5 }, (_, i) => ({ name: `Dish ${i}`, kcalMin: 200, kcalMax: 300 }));
    assert.equal(readMenuScan({ picks: many }).picks.length, 3);
    assert.deepEqual(readMenuScan(null), { picks: [] });
    assert.deepEqual(readMenuScan({ picks: "no" }), { picks: [] });
  });

  test("puts the user's numbers in the prompt", () => {
    const prompt = menuScanUserPrompt({ kcalLeft: 1120.4, proteinLeft: 52, diet: "vegetarian", allergies: ["peanuts"] });
    assert.match(prompt, /Calories left today: 1120/);
    assert.match(prompt, /Allergies: peanuts/);
  });
});
