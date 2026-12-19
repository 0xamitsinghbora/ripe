import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { contrastRatio } from "./contrast";
import { families, familyFor, gutter, palettes, pillarColors, radius, shadowFor, space, typeScale, type FamilyKey } from "./theme";

const SCHEMES = ["light", "dark"] as const;
const FAMILY_KEYS: FamilyKey[] = ["protein", "carbs", "fat", "water", "train", "fiber"];

describe("palettes", () => {
  it("are neutral with an ink main action", () => {
    assert.deepEqual(palettes.light.bg, [246, 246, 243]);
    assert.deepEqual(palettes.dark.bg, [17, 17, 19]);
    assert.deepEqual(palettes.light.accent, palettes.light.text);
    assert.deepEqual(palettes.dark.accent, palettes.dark.text);
    // Success is ink, never green.
    assert.deepEqual(palettes.light.success, palettes.light.text);
  });

  it("keep text readable on the background and on cards", () => {
    for (const scheme of SCHEMES) {
      const p = palettes[scheme];
      for (const fg of ["text", "textSecondary", "textTertiary"] as const) {
        for (const bg of ["bg", "surface"] as const) {
          assert.ok(contrastRatio(p[fg], p[bg]) >= 4.5, `${scheme} ${fg} on ${bg}`);
        }
      }
      assert.ok(contrastRatio(p.onAccent, p.accent) >= 7, `${scheme} onAccent on accent`);
    }
  });
});

describe("families", () => {
  it("have ink on tint at 7:1 or better, in both schemes", () => {
    for (const scheme of SCHEMES) {
      for (const key of FAMILY_KEYS) {
        const f = families[scheme][key];
        assert.ok(contrastRatio(f.ink, f.tint) >= 7, `${scheme} ${key}: ${contrastRatio(f.ink, f.tint).toFixed(2)}`);
      }
    }
  });

  it("familyFor reads a scheme's family", () => {
    assert.equal(familyFor("dark", "protein"), families.dark.protein);
  });

  it("pillars match their families' data colours", () => {
    const toHex = (rgb: readonly number[]) => `#${rgb.map((c) => c.toString(16).padStart(2, "0").toUpperCase()).join("")}`;
    assert.equal(pillarColors.diet.accent, families.dark.fiber.data);
    assert.equal(pillarColors.workout.accent, families.dark.train.data);
    assert.equal(pillarColors.recovery.accent, families.dark.fat.data);
    assert.equal(pillarColors.sleep.accent, families.dark.water.data);
    for (const key of ["diet", "workout", "recovery", "sleep"] as const) {
      assert.equal(toHex(pillarColors[key].rgb), pillarColors[key].accent);
      assert.deepEqual(pillarColors[key].rgb, palettes.dark[key]);
    }
  });
});

describe("typeScale", () => {
  it("never goes below 11, and only overline is under 12", () => {
    for (const [name, style] of Object.entries(typeScale)) {
      assert.ok(style.fontSize >= (name === "overline" ? 11 : 12), name);
      assert.ok(style.lineHeight >= style.fontSize, name);
    }
  });

  it("uses 800 for titles and the hero number", () => {
    for (const name of ["display", "title1", "question", "title2", "headline", "overline"] as const) {
      assert.equal(typeScale[name].fontWeight, "800", name);
    }
  });
});

describe("radius and type scale keys", () => {
  it("keep their names", () => {
    for (const key of ["xxs", "xs", "sm", "md", "lg", "xl", "full"] as const) assert.equal(typeof radius[key], "number");
    assert.equal(typeScale.headline.fontSize, 17);
  });
});

describe("spacing, radius and shadow", () => {
  it("stays on the 4/8 grid with a 20 gutter", () => {
    for (const value of Object.values(space)) assert.equal(value % 4, 0);
    assert.equal(gutter, 20);
  });

  it("uses 26 for cards and 30 for sheets", () => {
    assert.equal(radius.lg, 26);
    assert.equal(radius.xl, 30);
  });

  it("gives dark cards an edge instead of a shadow", () => {
    assert.match(shadowFor("card", "dark"), /255, 255, 255/);
    assert.match(shadowFor("card", "light"), /20, 20, 30/);
  });
});
