import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  appendHealthMarker,
  buildHealthMarkerEntry,
  deleteHealthMarkerById,
  MAX_HEALTH_MARKER_NOTE_LEN,
} from "./healthMarkerOps";

describe("healthMarkerOps", () => {
  it("builds a validated entry with canonical unit and trimmed bounded note", () => {
    const built = buildHealthMarkerEntry({
      id: "m1",
      key: "hba1c",
      value: 5.64,
      note: `  ${"x".repeat(MAX_HEALTH_MARKER_NOTE_LEN + 20)}  `,
      now: 1000,
    });
    assert.equal(built.ok, true);
    assert.equal(built.entry.id, "m1");
    assert.equal(built.entry.unit, "%");
    assert.equal(built.entry.value, 5.6);
    assert.equal(built.entry.at, 1000);
    assert.equal(built.entry.note?.length, MAX_HEALTH_MARKER_NOTE_LEN);
  });

  it("rejects out-of-range physiological readings", () => {
    const tooLow = buildHealthMarkerEntry({ id: "m2", key: "blood_pressure_systolic", value: 20 });
    assert.equal(tooLow.ok, false);
    const nan = buildHealthMarkerEntry({ id: "m3", key: "resting_heart_rate", value: Number.NaN });
    assert.equal(nan.ok, false);
  });

  it("appends sorted oldest-to-newest and enforces the max entry cap", () => {
    const a = { id: "a", key: "hdl" as const, value: 50, unit: "mg/dL", at: 3000 };
    const b = { id: "b", key: "hdl" as const, value: 52, unit: "mg/dL", at: 1000 };
    const c = { id: "c", key: "hdl" as const, value: 55, unit: "mg/dL", at: 2000 };
    const appended = appendHealthMarker(appendHealthMarker([a], b, 2), c, 2);
    assert.deepEqual(
      appended.map((e) => e.id),
      ["c", "a"],
    );
  });

  it("deletes an entry by id without mutating the source array", () => {
    const list = [
      { id: "a", key: "ldl" as const, value: 110, unit: "mg/dL", at: 1000 },
      { id: "b", key: "ldl" as const, value: 105, unit: "mg/dL", at: 2000 },
    ];
    const next = deleteHealthMarkerById(list, "a");
    assert.equal(list.length, 2);
    assert.deepEqual(
      next.map((e) => e.id),
      ["b"],
    );
  });
});
