import assert from "node:assert/strict";
import { test } from "node:test";
import { SKIN_CONCERNS, type SkinConcern } from "../domain";
import {
  inferSkinClimate,
  rampStatusFor,
  skinRoutine,
  stepDownRoutine,
  type SkinRoutine,
} from "./skinRoutine";

const hasRetinoid = (r: SkinRoutine) =>
  [...r.am, ...r.pm, ...r.notes.map((label) => ({ label, detail: "" }))].some((s) =>
    /retinol|retinoid|tretinoin|adapalene|isotretinoin/i.test(`${s.label} ${s.detail}`),
  );

const assertInvariants = (r: SkinRoutine, label: string) => {
  assert.ok(r.am.length >= 3 && r.am.length <= 4, `${label}: AM step count ${r.am.length}`);
  assert.ok(r.pm.length >= 2 && r.pm.length <= 4, `${label}: PM step count ${r.pm.length}`);
  assert.equal(r.am.at(-1)?.kind, "sunscreen", `${label}: AM must end with sunscreen`);
  assert.match(r.am.at(-1)?.label ?? "", /SPF 30\+/i, `${label}: sunscreen must be SPF 30+`);
  assert.ok(
    r.pm.filter((s) => s.kind === "treatment").length <= 1,
    `${label}: at most one PM active`,
  );
  assert.ok(
    r.am.filter((s) => s.kind === "treatment").length <= 1,
    `${label}: at most one AM active`,
  );
  assert.equal(hasRetinoid(r), false, `${label}: retinoids must never appear`);
  assert.ok(
    r.notes.some((n) => /2 weeks/i.test(n)),
    `${label}: missing 2-week note`,
  );
  assert.ok(
    r.notes.some((n) => /patch test/i.test(n)),
    `${label}: missing patch test note`,
  );
};

void test("empty and undefined return the base AM/PM routine", () => {
  for (const input of [undefined, [] as SkinConcern[]]) {
    const r = skinRoutine(input);
    assertInvariants(r, String(input));
    assert.deepEqual(
      r.am.map((s) => s.kind),
      ["cleanser", "moisturiser", "sunscreen"],
    );
    assert.deepEqual(
      r.pm.map((s) => s.kind),
      ["cleanser", "moisturiser"],
    );
  }
});

void test("every concern alone satisfies all invariants", () => {
  for (const concern of SKIN_CONCERNS) {
    assertInvariants(skinRoutine([concern]), concern);
    assertInvariants(skinRoutine([concern], { maternity: true }), `${concern}+maternity`);
  }
});

void test("every pair of concerns satisfies all invariants", () => {
  for (let i = 0; i < SKIN_CONCERNS.length; i++) {
    for (let j = i + 1; j < SKIN_CONCERNS.length; j++) {
      const pair: SkinConcern[] = [SKIN_CONCERNS[i], SKIN_CONCERNS[j]];
      assertInvariants(skinRoutine(pair), pair.join("+"));
      assertInvariants(skinRoutine(pair, { maternity: true }), `${pair.join("+")}+maternity`);
    }
  }
});

void test("sensitive wins over all other concerns and removes every active", () => {
  const r = skinRoutine(SKIN_CONCERNS);
  assertInvariants(r, "all+sensitive");
  assert.equal(
    r.am.some((s) => s.kind === "treatment"),
    false,
  );
  assert.equal(
    r.pm.some((s) => s.kind === "treatment"),
    false,
  );
  assert.match(r.am[0].label, /fragrance-free/i);
  assert.match(r.pm[0].label, /fragrance-free/i);
  assert.match(r.am[1].label, /fragrance-free/i);
  assert.match(r.pm[1].label, /fragrance-free/i);
});

void test("acne + pigmentation uses one PM active: azelaic acid", () => {
  const r = skinRoutine(["acne", "pigmentation"]);
  assertInvariants(r, "acne+pigmentation");
  const pmActives = r.pm.filter((s) => s.kind === "treatment");
  assert.equal(pmActives.length, 1);
  assert.match(pmActives[0].label, /azelaic acid/i);
});

void test("oily + dry (combination) uses gel cleanser, light moisturiser and patch note", () => {
  const r = skinRoutine(["oily", "dry"]);
  assertInvariants(r, "oily+dry");
  assert.match(r.am[0].label, /gel/i);
  assert.match(r.pm[0].label, /gel/i);
  assert.match(r.am.find((s) => s.kind === "moisturiser")?.label ?? "", /light/i);
  assert.ok(r.notes.some((n) => /richer cream on dry patches/i.test(n)));
});

void test("maternity swaps salicylic acid and benzoyl peroxide for azelaic acid with doctor note", () => {
  const regular = skinRoutine(["acne"]);
  assert.match(regular.pm.find((s) => s.kind === "treatment")?.label ?? "", /salicylic|benzoyl/i);

  const mat = skinRoutine(["acne"], { maternity: true });
  assertInvariants(mat, "acne+maternity");
  const pmText = mat.pm.map((s) => `${s.label} ${s.detail}`).join(" ");
  assert.doesNotMatch(pmText, /salicylic|benzoyl/i);
  assert.match(pmText, /azelaic acid/i);
  assert.ok(mat.notes.some((n) => /doctor.*pregnant or breastfeeding/i.test(n)));
});

void test("climate hint and owned products enrich routine steps without breaking invariants", () => {
  const r = skinRoutine(["acne"], {
    climate: "humid",
    ownedProducts: [
      { id: "1", stepKind: "cleanser", label: "My Gentle Gel Wash", startedAt: "2026-12-01T00:00:00Z" },
    ],
  });
  assertInvariants(r, "acne+humid+owned");
  assert.equal(r.am[0].ownedLabel, "My Gentle Gel Wash");
  assert.ok(r.notes.some((n) => /humid/i.test(n)));

  const dryR = skinRoutine(["dry"], { climate: "dry" });
  assertInvariants(dryR, "dry+dryClimate");
  assert.ok(dryR.notes.some((n) => /damp skin/i.test(n)));
});

void test("stepDownRoutine pauses the most recently introduced active safely", () => {
  const res = stepDownRoutine(["acne"], {
    reaction: "stinging",
    ownedProducts: [
      {
        id: "old",
        stepKind: "treatment",
        label: "Niacinamide",
        activeKey: "niacinamide",
        startedAt: "2026-11-01T00:00:00Z",
      },
      {
        id: "new",
        stepKind: "treatment",
        label: "Salicylic acid",
        activeKey: "salicylic_acid",
        startedAt: "2026-12-20T00:00:00Z",
      },
    ],
  });
  assert.equal(res.pausedActive, "salicylic_acid");
  assert.ok(res.nextPausedActives.includes("salicylic_acid"));
  assert.equal(res.routine.isSteppedDown, true);
  assert.equal(res.routine.pm.some((s) => s.activeKey === "salicylic_acid"), false);
  assertInvariants(res.routine, "stepped-down-acne");
});

void test("stepDownRoutine handles sensitive/no-active routine without crashing", () => {
  const res = stepDownRoutine(["sensitive"], { reaction: "redness" });
  assert.equal(res.pausedActive, null);
  assert.equal(res.routine.isSteppedDown, true);
  assert.equal(res.routine.am.some((s) => s.kind === "treatment"), false);
  assert.equal(res.routine.pm.some((s) => s.kind === "treatment"), false);
  assertInvariants(res.routine, "stepped-down-sensitive");
});

void test("rampStatusFor tracks patch-test, 14-day ramp, and settled phases", () => {
  const base = Date.parse("2026-12-23T12:00:00Z");
  assert.equal(rampStatusFor("2026-12-23T06:00:00Z", base).phase, "patch_test");
  assert.equal(rampStatusFor("2026-12-18T12:00:00Z", base).phase, "ramp");
  assert.equal(rampStatusFor("2026-12-18T12:00:00Z", base).daysRemaining, 9);
  assert.equal(rampStatusFor("2026-12-01T12:00:00Z", base).phase, "settled");
});

void test("inferSkinClimate returns humid for south/east India and temperate otherwise", () => {
  assert.equal(inferSkinClimate({ indianRegion: "south" }), "humid");
  assert.equal(inferSkinClimate({ indianRegion: "east" }), "humid");
  assert.equal(inferSkinClimate({ indianRegion: "north" }), "temperate");
  assert.equal(inferSkinClimate({ indianRegion: "west" }), "temperate");
  assert.equal(inferSkinClimate(undefined), "temperate");
});
