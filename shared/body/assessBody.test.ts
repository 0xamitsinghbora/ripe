import assert from "node:assert/strict";
import { test } from "node:test";
import assessBody from "./assessBody";

void test("measured waist does not add the +1.5 in trouser vanity offset", () => {
  const base = {
    sex: "female" as const,
    birthDate: new Date(2000, 0, 1).getTime(),
    height: 1.52,
    weight: 62,
    resistanceTrainingExperience: "none" as const,
  };
  const labelEstimate = assessBody({ ...base, trouser: { size: 28, weight: 62 } });
  const measuredEstimate = assessBody({ ...base, trouser: { size: 28, weight: 62, measured: true } });

  assert.ok(
    measuredEstimate.bodyFat < labelEstimate.bodyFat,
    `expected measured (${measuredEstimate.bodyFat}) < label (${labelEstimate.bodyFat})`,
  );
});
