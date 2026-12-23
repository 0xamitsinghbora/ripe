import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { EXERCISE_LIBRARY } from "@/shared/planning/exerciseLibrary";
import { getMachineSpotGuide, MACHINE_SPOT_GUIDES } from "./exerciseMachineGuide";

const MAX_COPY_LEN = 140;

describe("exerciseMachineGuide", () => {
  it("covers every machine and cable exercise in EXERCISE_LIBRARY", () => {
    const required = EXERCISE_LIBRARY.filter(
      (ex) => ex.equipment.includes("machine") || ex.equipment.includes("cable"),
    );
    assert.ok(required.length > 0);
    for (const ex of required) {
      const guide = getMachineSpotGuide(ex.id);
      assert.ok(guide, `Missing MachineSpotGuide for ${ex.id} (${ex.name})`);
    }
  });

  it("keeps every guide entry concise, non-empty, and tied to a valid exercise id", () => {
    const validIds = new Set(EXERCISE_LIBRARY.map((ex) => ex.id));
    for (const [id, guide] of Object.entries(MACHINE_SPOT_GUIDES)) {
      assert.ok(validIds.has(id), `Unknown exercise id in MACHINE_SPOT_GUIDES: ${id}`);
      assert.ok(guide, `${id} guide missing`);
      assert.ok(guide.commonLabel.trim().length > 0, `${id} commonLabel empty`);
      assert.ok(guide.howToSpot.trim().length > 0, `${id} howToSpot empty`);
      assert.ok(guide.quickSetup.trim().length > 0, `${id} quickSetup empty`);
      assert.ok(guide.commonLabel.length <= MAX_COPY_LEN, `${id} commonLabel too long`);
      assert.ok(guide.howToSpot.length <= MAX_COPY_LEN, `${id} howToSpot too long`);
      assert.ok(guide.quickSetup.length <= MAX_COPY_LEN, `${id} quickSetup too long`);
    }
  });

  it("resolves by exercise name case-insensitively and returns undefined for custom moves", () => {
    assert.equal(getMachineSpotGuide("leg press")?.commonLabel, "45° Leg Press");
    assert.equal(getMachineSpotGuide("custom garage move"), undefined);
  });
});
