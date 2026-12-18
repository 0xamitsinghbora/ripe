import assert from "node:assert/strict";
import { test } from "node:test";
import { palettes, pillarColors, radius, typeScale } from "./theme";

void test("dark palette uses HealthOS Night canvas and Graphite card surfaces", () => {
  assert.deepEqual(palettes.dark.bg, [27, 27, 29]);
  assert.deepEqual(palettes.dark.surface, [42, 42, 45]);
  assert.deepEqual(palettes.dark.accent, [255, 138, 43]);
  assert.deepEqual(palettes.dark.onAccent, [27, 27, 29]);
});

void test("both schemes and pillarColors define Diet, Workout, Recovery, and Sleep", () => {
  assert.deepEqual(palettes.dark.diet, [255, 138, 43]);
  assert.deepEqual(palettes.dark.workout, [245, 138, 192]);
  assert.deepEqual(palettes.dark.recovery, [195, 168, 255]);
  assert.deepEqual(palettes.dark.sleep, [59, 121, 242]);

  for (const key of ["diet", "workout", "recovery", "sleep"] as const) {
    assert.equal(palettes.light[key].length, 3);
    assert.equal(pillarColors[key].accent.startsWith("#"), true);
    assert.deepEqual(pillarColors[key].rgb, palettes.dark[key]);
  }
});

void test("radius and typeScale preserve existing keys and HealthOS metrics", () => {
  assert.equal(radius.xxs, 3);
  assert.equal(radius.xs, 5);
  assert.equal(radius.sm, 7);
  assert.equal(radius.md, 18);
  assert.equal(radius.lg, 20);
  assert.equal(radius.xl, 22);
  assert.equal(radius.full, 9999);

  assert.equal(typeScale.display.fontWeight, "400");
  assert.equal(typeScale.title1.fontWeight, "400");
  assert.equal(typeScale.headline.fontSize, 17);
});
