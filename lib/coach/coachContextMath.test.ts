import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { coachCycleContext, remainingMacros } from "./coachContextMath";

describe("remainingMacros (ISSUE-0099)", () => {
  it("computes remaining macros directly from effective target minus eaten", () => {
    assert.deepEqual(
      remainingMacros(
        { kcal: 1893, proteinG: 120, carbsG: 240, fatG: 50 },
        { kcal: 137, proteinG: 3, carbsG: 18, fatG: 5 },
      ),
      { kcal: 1756, proteinG: 117, carbsG: 222, fatG: 45 },
    );
  });

  it("preserves negative remaining kcal when over target", () => {
    const out = remainingMacros(
      { kcal: 1800, proteinG: 100, carbsG: 200, fatG: 55 },
      { kcal: 1950, proteinG: 110, carbsG: 220, fatG: 60 },
    );
    assert.equal(out.kcal, -150);
  });
});

describe("coachCycleContext (ISSUE-0099)", () => {
  const now = new Date(2026, 11, 22, 12, 0).getTime();

  it("omits cycle context for males, menopause, or disabled tracking", () => {
    const log = {
      enabled: true,
      usualCycleDays: 31,
      periods: [{ start: "2026-12-22", flow: "heavy" as const, symptoms: ["cramps" as const] }],
    };
    assert.equal(coachCycleContext({ sex: "male" }, log, now), undefined);
    assert.equal(coachCycleContext({ sex: "female", menopauseStage: "menopause" }, log, now), undefined);
    assert.equal(coachCycleContext({ sex: "female" }, { ...log, enabled: false }, now), undefined);
  });

  it("includes day, length, flow, symptoms and water flag on Period Day 1", () => {
    const ctx = coachCycleContext(
      { sex: "female" },
      {
        enabled: true,
        usualCycleDays: 31,
        periods: [{ start: "2026-12-22", flow: "heavy", symptoms: ["cramps", "bloating"] }],
      },
      now,
    );
    assert.deepEqual(ctx, {
      day: 1,
      lengthDays: 31,
      flow: "heavy",
      symptoms: ["cramps", "bloating"],
      isWaterDay: true,
    });
  });
});
