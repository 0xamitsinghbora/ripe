import assert from "node:assert/strict";
import { test } from "node:test";
import { WORKOUT_INJURIES } from "@/shared/domain";
import { findLibraryExercise, isExerciseSafeForInjuries } from "@/shared/planning/exerciseLibrary";
import { injurySwaps } from "./injurySwaps";

void test("every injury has examples, and each swap is safe for it", () => {
  for (const injury of WORKOUT_INJURIES) {
    const swaps = injurySwaps([injury]);
    assert.ok(swaps.length >= 2, `${injury}: ${swaps.length}`);
    for (const { from, to } of swaps) {
      const before = findLibraryExercise(from);
      const after = findLibraryExercise(to);
      assert.ok(before && !isExerciseSafeForInjuries(before, [injury]), from);
      assert.ok(after && isExerciseSafeForInjuries(after, [injury]), to);
    }
  }
});

void test("several injuries share the list, and swaps suit all of them", () => {
  const injuries = ["knee_pain", "lower_back_injury"] as const;
  const swaps = injurySwaps(injuries);
  assert.equal(swaps.length, 3);
  for (const { to } of swaps) {
    const after = findLibraryExercise(to);
    assert.ok(after && isExerciseSafeForInjuries(after, injuries), to);
  }
  assert.equal(new Set(swaps.flatMap((s) => [s.from, s.to])).size, 6);
});

void test("no injuries, no swaps", () => {
  assert.deepEqual(injurySwaps([]), []);
});
