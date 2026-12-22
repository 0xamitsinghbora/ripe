import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { fakeAi, makeServer } from "./helpers";

function photoForm() {
  const form = new FormData();
  form.append("photo", new File([new Uint8Array([0xff, 0xd8, 0xff, 0xd9])], "meal.jpg", { type: "image/jpeg" }));
  return form;
}

describe("photo recognition", () => {
  test("a photo with no food is a typed 422, not stored", async () => {
    const ai = fakeAi([
      { isFood: false, name: "", items: [], alternatives: [], confidence: 0 },
      { isFood: true, name: "toast", items: [{ name: "white bread", grams: 60 }], alternatives: [], confidence: 0.9 },
    ]);
    const server = await makeServer(ai);

    const res = await server.call("POST", "/v1/analyze/photo", { body: photoForm() });
    assert.equal(res.status, 422);
    assert.equal(res.json.error.code, "not_food");

    const next = await server.call("POST", "/v1/analyze/photo", { body: photoForm() });
    assert.equal(next.status, 200, JSON.stringify(next.json));
    await server.close();
  });

  test("the prompt asks for hidden fats, preparation and isFood, and the reply carries confidence", async () => {
    const ai = fakeAi([
      {
        isFood: true,
        name: "eggs",
        items: [{ name: "egg", grams: 100, preparation: "fried" }],
        alternatives: [],
        confidence: 0.85,
      },
    ]);
    const server = await makeServer(ai);
    const res = await server.call("POST", "/v1/analyze/photo", { body: photoForm() });
    assert.equal(res.status, 200, JSON.stringify(res.json));
    assert.equal(res.json.confidence, 0.85);
    assert.match(ai.prompts[0], /oil, ghee or butter/);
    assert.match(ai.prompts[0], /"isFood"/);
    assert.match(ai.prompts[0], /preparation/);
    assert.equal(ai.prompts.length, 1, "no second look for a plausible answer");
    await server.close();
  });

  test("an implausible first answer gets a second look, whose answer is used", async () => {
    const ai = fakeAi([
      { isFood: true, name: "rice", items: [{ id: "indb:ASC113", name: "rice", grams: 1400 }], alternatives: [], confidence: 0.4 },
      { isFood: true, name: "rice", items: [{ id: "indb:ASC113", name: "rice", grams: 250 }], alternatives: [], confidence: 0.8 },
    ]);
    const server = await makeServer(ai);
    const res = await server.call("POST", "/v1/analyze/photo", { body: photoForm() });
    assert.equal(res.status, 200, JSON.stringify(res.json));
    assert.equal(ai.prompts.length, 2);
    assert.match(ai.prompts[1], /SECOND LOOK/);
    assert.match(ai.prompts[1], /over 800 g/);
    assert.equal(res.json.items[0].grams, 250);
    assert.equal(res.json.confidence, 0.8);
    await server.close();
  });

  test("when the second look fails, the first answer stands", async () => {
    const ai = fakeAi([
      { isFood: true, name: "mystery", items: [{ name: "zzqx frobnicated wibble", grams: 100 }, { name: "white bread", grams: 60 }], alternatives: [], confidence: 0.9 },
    ]);
    const server = await makeServer(ai);
    const res = await server.call("POST", "/v1/analyze/photo", { body: photoForm() });
    assert.equal(res.status, 200, JSON.stringify(res.json));
    assert.equal(ai.prompts.length, 2, "unmatched food triggered a second look");
    assert.deepEqual(res.json.unmatched, ["zzqx frobnicated wibble"]);
    assert.equal(res.json.items.length, 1);
    await server.close();
  });
});

describe("corrections", () => {
  test("a correction the rules can't read goes to the model, which may only edit items the user named", async () => {
    const ai = fakeAi([
      {
        ops: [
          { op: "replace", item: 0, name: "chole", grams: 200 },
          { op: "remove", item: 1 },
        ],
      },
    ]);
    const server = await makeServer(ai);
    const res = await server.call("POST", "/v1/analyze/correct", {
      body: {
        items: [
          { name: "rajma curry", grams: 180 },
          { name: "boiled rice", grams: 200 },
        ],
        correction: "the curry was actually chole",
      },
    });
    assert.equal(res.status, 200, JSON.stringify(res.json));
    assert.equal(ai.prompts.length, 1);
    const names = (res.json.items as { name: string }[]).map((i) => i.name.toLowerCase());
    assert.equal(names.length, 2, JSON.stringify(names));
    assert.ok(names.some((n) => /chole|chickpea|chana/.test(n)), JSON.stringify(names));
    assert.ok(names.some((n) => n.includes('rice')), "the rice, which the user didn't name, stays");
    await server.close();
  });

  test("'dal is 200 g' sets the plan dal's weight in place, without a table search", async () => {
    const ai = fakeAi();
    const server = await makeServer(ai);
    const res = await server.call("POST", "/v1/analyze/correct", {
      body: { items: [{ name: "Toor / Arhar Dal Fry", grams: 180 }], correction: "dal is 200 g" },
    });
    assert.equal(res.status, 200, JSON.stringify(res.json));
    assert.equal(ai.prompts.length, 0, "the rules read it");
    const items = res.json.items as { name: string; grams: number }[];
    assert.deepEqual(items.map((i) => [i.name, i.grams]), [["Toor / Arhar Dal Fry", 200]]);
    await server.close();
  });

  test("untouched plan dishes keep their own food on a correction", async () => {
    const server = await makeServer(fakeAi());
    const res = await server.call("POST", "/v1/analyze/correct", {
      body: {
        items: [
          { name: "Toor / Arhar Dal Fry", grams: 180 },
          { name: "Low-Fat Paneer Bhurji", grams: 150 },
        ],
        correction: "make the dal 2 katori",
      },
    });
    assert.equal(res.status, 200, JSON.stringify(res.json));
    const names = (res.json.items as { name: string }[]).map((i) => i.name);
    assert.deepEqual(names, ["Toor / Arhar Dal Fry", "Low-Fat Paneer Bhurji"]);
    await server.close();
  });

  test("a plan dish's short label beats a loose FDC search ('paneer bhurji' is not Swiss cheese)", async () => {
    const server = await makeServer(fakeAi());
    const res = await server.call("POST", "/v1/analyze/text", {
      body: { description: "paneer bhurji" },
    });
    assert.equal(res.status, 200, JSON.stringify(res.json));
    const names = (res.json.items as { name: string }[]).map((i) => i.name);
    assert.deepEqual(names, ["Low-Fat Paneer Bhurji"]);
    await server.close();
  });

  test("when the model is down, the rules' reading stands", async () => {
    const server = await makeServer(fakeAi());
    const res = await server.call("POST", "/v1/analyze/correct", {
      body: { items: [{ name: "boiled rice", grams: 200 }], correction: "100g dal" },
    });
    assert.equal(res.status, 200, JSON.stringify(res.json));
    assert.equal(res.json.items.length, 2);
    await server.close();
  });
});

describe("app support", () => {
  test("/health checks the database and reports the minimum app version", async () => {
    const server = await makeServer(fakeAi(), { minAppVersion: "1.2.0" });
    const res = await server.call("GET", "/health");
    assert.equal(res.status, 200);
    assert.deepEqual(res.json, { status: "ok", minAppVersion: "1.2.0" });
    await server.close();
  });
});

describe("per-item review, containers and remembered corrections", () => {
  type Item = { name: string; grams: number; review?: string; portion?: { unit: string; amount: number; standardGrams: number } };

  function personalPhotoForm(personal: unknown) {
    const form = photoForm();
    form.append("personal", JSON.stringify(personal));
    return form;
  }

  test("an item the model is unsure of is flagged; a sure one isn't", async () => {
    const ai = fakeAi([
      {
        isFood: true,
        name: "toast and egg",
        items: [
          { name: "white bread", grams: 60, confidence: 0.95 },
          { name: "boiled egg", grams: 50, confidence: 0.3 },
        ],
        alternatives: [],
        confidence: 0.8,
      },
    ]);
    const server = await makeServer(ai);
    const res = await server.call("POST", "/v1/analyze/photo", { body: photoForm() });
    assert.equal(res.status, 200, JSON.stringify(res.json));
    const items = res.json.items as Item[];
    assert.match(ai.prompts[0], /"confidence"/);
    assert.equal(items.find((i) => /bread/i.test(i.name))?.review, undefined);
    assert.equal(items.find((i) => /egg/i.test(i.name))?.review, "unsure");
    await server.close();
  });

  test("a guessed portion far outside a normal serving is clamped and flagged without a second look", async () => {
    const reply = { isFood: true, name: "chapati", items: [{ name: "chapati", grams: 450, confidence: 0.9 }], alternatives: [], confidence: 0.9 };
    const ai = fakeAi([reply]);
    const server = await makeServer(ai);
    const res = await server.call("POST", "/v1/analyze/photo", { body: photoForm() });
    assert.equal(res.status, 200, JSON.stringify(res.json));
    const [item] = res.json.items as Item[];
    assert.ok(item.grams < 450, `clamped: ${String(item.grams)} g`);
    assert.equal(item.review, "portion");
    assert.equal(ai.prompts.length, 1, "clamped portion stands without a second look");
    await server.close();
  });

  test("a single unmatched side alongside resolved items skips the second look", async () => {
    const ai = fakeAi([
      {
        isFood: true,
        name: "breakfast",
        items: [
          { name: "white bread", grams: 60 },
          { name: "egg", grams: 100 },
          { name: "zzqx frobnicated wibble", grams: 40 },
        ],
        alternatives: [],
        confidence: 0.9,
      },
    ]);
    const server = await makeServer(ai);
    const res = await server.call("POST", "/v1/analyze/photo", { body: photoForm() });
    assert.equal(res.status, 200, JSON.stringify(res.json));
    assert.equal(ai.prompts.length, 1, "minority unmatched item skips expensive second look");
    assert.deepEqual(res.json.unmatched, ["zzqx frobnicated wibble"]);
    await server.close();
  });

  test("a food in the user's own katori weighs ml × fill × density, and the prompt names the katori", async () => {
    const ai = fakeAi([
      {
        isFood: true,
        name: "dal",
        items: [{ name: "dal", grams: 90, container: "Steel katori", fill: 1, confidence: 0.9 }],
        alternatives: [],
        confidence: 0.9,
      },
    ]);
    const server = await makeServer(ai);
    const personal = { containers: [{ name: "steel katori", kind: "katori", ml: 200 }] };
    const res = await server.call("POST", "/v1/analyze/photo", { body: personalPhotoForm(personal) });
    assert.equal(res.status, 200, JSON.stringify(res.json));
    assert.match(ai.prompts[0], /"steel katori" \(200 ml\)/);
    const total = (res.json.items as Item[]).reduce((sum, i) => sum + i.grams, 0);
    assert.ok(Math.abs(total - 204) <= 2, `200 ml × 1.0 × 1.02 g/ml, got ${String(total)} g`);
    await server.close();
  });

  test("typed \"1 katori dal\" uses the user's katori size", async () => {
    const server = await makeServer(fakeAi([]));
    const typed = async (personal?: unknown) =>
      (await server.call("POST", "/v1/analyze/text", { body: { description: "1 katori dal", personal } })).json
        .items as Item[];
    const generic = await typed();
    const mine = await typed({ containers: [{ name: "big katori", kind: "katori", ml: 250 }] });
    assert.equal(generic[0].grams, 150);
    assert.equal(mine[0].grams, 255);
    await server.close();
  });

  test("photos go to the photo model; text stays on the cheap one", async () => {
    const textAi = fakeAi([]);
    const photoAi = fakeAi([{ isFood: true, name: "rice", items: [{ id: "indb:ASC113", name: "rice", grams: 200 }], alternatives: [], confidence: 0.9 }]);
    const server = await makeServer(textAi, { photoAi });
    const res = await server.call("POST", "/v1/analyze/photo", { body: photoForm() });
    assert.equal(res.status, 200, JSON.stringify(res.json));
    assert.equal(photoAi.prompts.length, 1);
    assert.equal(textAi.prompts.length, 0);
    await server.close();
  });

  test("a household unit becomes grams with the user's katori or the standard one", async () => {
    const reply = {
      isFood: true,
      name: "dal",
      items: [{ id: "indb:ASC155", name: "dal", grams: 180, unit: "katori", amount: 0.75, confidence: 0.9 }],
      alternatives: [],
      confidence: 0.9,
    };
    const ai = fakeAi([reply, reply]);
    const server = await makeServer(ai);
    const photo = async (personal?: unknown) => {
      const form = photoForm();
      if (personal) form.append("personal", JSON.stringify(personal));
      const res = await server.call("POST", "/v1/analyze/photo", { body: form });
      assert.equal(res.status, 200, JSON.stringify(res.json));
      return (res.json.items as Item[])[0].grams;
    };
    // 0.75 × 150 ml × dal's 1.02 g/ml, not the 180 g guess.
    assert.equal(await photo(), 115);
    assert.equal(await photo({ containers: [{ name: "big katori", kind: "katori", ml: 200 }] }), 153);
    assert.match(ai.prompts[0], /"unit" \(katori, bowl, ladle/);
    await server.close();
  });

  test("household grams count only when they roughly agree with the gram guess", async () => {
    const dal = (grams: number | undefined, amount: number) => ({
      isFood: true,
      name: "dal",
      items: [{ id: "indb:ASC155", name: "dal", ...(grams ? { grams } : {}), unit: "katori", amount, confidence: 0.9 }],
      alternatives: [],
      confidence: 0.9,
    });
    // Agreeing: the unit's grams, no flag. Disagreeing: the guess, flagged.
    // No guess: the unit's grams stand.
    const ai = fakeAi([dal(180, 0.75), dal(400, 0.25), dal(undefined, 0.75)]);
    const server = await makeServer(ai);
    const photo = async () => {
      const res = await server.call("POST", "/v1/analyze/photo", { body: photoForm() });
      assert.equal(res.status, 200, JSON.stringify(res.json));
      return (res.json.items as Item[])[0];
    };
    const agreeing = await photo();
    assert.equal(agreeing.grams, 115);
    assert.equal(agreeing.review, undefined);
    const disagreeing = await photo();
    assert.ok(disagreeing.grams > 115, String(disagreeing.grams));
    assert.ok(disagreeing.review === "unsure" || disagreeing.review === "portion", String(disagreeing.review));
    assert.equal(disagreeing.portion, undefined, "the guess isn't a vessel's worth");
    assert.equal((await photo()).grams, 115);
    await server.close();
  });

  test("a learned vessel size scales photo and typed household amounts", async () => {
    const reply = {
      isFood: true,
      name: "dal",
      items: [{ id: "indb:ASC155", name: "dal", grams: 150, unit: "katori", amount: 0.75, confidence: 0.9 }],
      alternatives: [],
      confidence: 0.9,
    };
    const ai = fakeAi([reply, reply, reply]);
    const server = await makeServer(ai);
    const photo = async (personal?: unknown) => {
      const form = photoForm();
      if (personal) form.append("personal", JSON.stringify(personal));
      const res = await server.call("POST", "/v1/analyze/photo", { body: form });
      assert.equal(res.status, 200, JSON.stringify(res.json));
      return (res.json.items as Item[])[0];
    };
    const standard = await photo();
    assert.equal(standard.grams, 115);
    assert.deepEqual(standard.portion, { unit: "katori", amount: 0.75, standardGrams: 115 });
    const learned = await photo({ unitScale: { katori: 1.3 } });
    assert.equal(learned.grams, Math.round(115 * 1.3));
    assert.equal(learned.portion?.standardGrams, 115, "edits still compare with the standard size");
    // A saved katori wins over the learned size and isn't a standard vessel.
    const own = await photo({ unitScale: { katori: 1.3 }, containers: [{ name: "big katori", kind: "katori", ml: 200 }] });
    assert.equal(own.grams, 153);
    assert.equal(own.portion, undefined);

    const typed = async (description: string, personal?: unknown) => {
      const res = await server.call("POST", "/v1/analyze/text", { body: { description, personal } });
      assert.equal(res.status, 200, JSON.stringify(res.json));
      return (res.json.items as Item[])[0];
    };
    const plain = await typed("1 katori dal");
    assert.equal(plain.portion?.unit, "katori");
    assert.equal(plain.portion.standardGrams, plain.grams);
    assert.equal((await typed("1 katori dal", { unitScale: { katori: 1.5 } })).grams, Math.round(plain.grams * 1.5));
    // Pieces and raw grams aren't vessel amounts.
    assert.equal((await typed("2 roti")).portion, undefined);
    assert.equal((await typed("200g dal")).portion, undefined);
    // Out-of-range scales are refused.
    const bad = await server.call("POST", "/v1/analyze/text", {
      body: { description: "dal", personal: { unitScale: { katori: 5 } } },
    });
    assert.equal(bad.status, 400);
    await server.close();
  });

  test("each food keeps its box on the photo; the plate scale is off unless switched on", async () => {
    const reply = {
      isFood: true,
      name: "rice and sabzi",
      items: [
        { id: "indb:ASC113", name: "rice", grams: 400, box: [300, 200, 550, 500], confidence: 0.9 },
        { name: "roti", pieces: 2, box: [600, 600, 700, 700], confidence: 0.9 },
      ],
      references: [{ kind: "thali", box: [100, 100, 700, 900] }],
      alternatives: [],
      confidence: 0.9,
    };
    const run = async (scalePortions: boolean) => {
      const server = await makeServer(fakeAi([reply]), { scalePortions });
      const res = await server.call("POST", "/v1/analyze/photo", { body: photoForm() });
      await server.close();
      assert.equal(res.status, 200, JSON.stringify(res.json));
      return res.json.items as (Item & { box?: number[] })[];
    };
    const off = await run(false);
    assert.deepEqual(off[0].box, [300, 200, 550, 500]);
    assert.ok(off[1].box);
    assert.equal(off[0].grams, 400);
    // On: the guess meets the size measured on the thali (geometric mean), so a 400 g guess comes down.
    const on = await run(true);
    assert.ok(on[0].grams < 400 && on[0].grams > 100, String(on[0].grams));
  });

  test("everyday combos split into their parts instead of one wrong row", async () => {
    const server = await makeServer(fakeAi([]));
    const typed = async (description: string) =>
      ((await server.call("POST", "/v1/analyze/text", { body: { description } })).json as { items: Item[] }).items;
    const expected: Record<string, RegExp[]> = {
      "rajma chawal": [/rajmah curry/i, /boiled rice/i],
      "dal chawal": [/dal/i, /boiled rice/i],
      "kadhi chawal": [/kadhi/i, /boiled rice/i],
      "chole bhature": [/chickpeas curry/i, /bhatura/i],
      "chole chawal": [/chickpeas curry/i, /boiled rice/i],
      "sambar rice": [/sambar/i, /boiled rice/i],
      "idli sambar": [/idli/i, /sambar/i],
    };
    for (const [description, parts] of Object.entries(expected)) {
      const items = await typed(description);
      assert.equal(items.length, 2, description);
      parts.forEach((part, i) => {
        assert.match(items[i].name, part, description);
      });
      for (const item of items) assert.ok(item.grams >= 40 && item.grams <= 250, `${description}: ${String(item.grams)} g`);
    }
    // A quantity scales the plate; a weight is shared out over the parts.
    const two = await typed("2 rajma chawal");
    assert.equal(two[0].grams, 2 * (await typed("rajma chawal"))[0].grams);
    const weighed = await typed("400g dal chawal");
    assert.equal(weighed[0].grams + weighed[1].grams, 400);
    // A real dish with "rice" in its name stays one dish.
    assert.match((await typed("curd rice"))[0].name, /curd rice/i);
    await server.close();
  });

  test("a remembered rename and usual portion apply; an explicit amount still wins", async () => {
    const server = await makeServer(fakeAi([]));
    const typed = async (description: string, personal?: unknown) =>
      (await server.call("POST", "/v1/analyze/text", { body: { description, personal } })).json as {
        name: string;
        items: Item[];
      };

    const renamed = await typed("chai", { renames: { chai: "black coffee" } });
    assert.match(renamed.items[0].name, /coffee/i);

    const [oats] = (await typed("oats")).items;
    const portions = { [oats.name.toLowerCase()]: 80 };
    assert.equal((await typed("oats", { portions })).items[0].grams, 80);
    assert.equal((await typed("50g oats", { portions })).items[0].grams, 50);
    await server.close();
  });

  test("everyday Indian and fitness foods resolve to realistic portions and whey macros (ISSUE-0076)", async () => {
    const server = await makeServer(fakeAi([]));
    type AnalyzedItem = {
      name: string;
      grams: number;
      macrosPer100g: { calories?: number; protein: number; carbs: number; fat: number };
    };
    const typed = async (description: string) => {
      const res = await server.call("POST", "/v1/analyze/text", { body: { description } });
      assert.equal(res.status, 200, JSON.stringify(res.json));
      return res.json.items as AnalyzedItem[];
    };

    const chai = await typed("1 cup chai with 2 marie biscuits");
    const marie = chai.find((i) => /marie/i.test(i.name));
    assert.ok(marie, JSON.stringify(chai));
    assert.equal(marie.grams, 14);

    const oats = await typed("1 bowl oats with chia seeds and milk");
    const chia = oats.find((i) => /chia/i.test(i.name));
    assert.ok(chia, JSON.stringify(oats));
    assert.equal(chia.grams, 12);

    const dosa = await typed("1 masala dosa with sambar and coconut chutney");
    const cocoChutney = dosa.find((i) => /coconut chutney/i.test(i.name));
    assert.ok(cocoChutney, JSON.stringify(dosa));
    assert.equal(cocoChutney.grams, 30);

    const chilla = await typed("1 katori moong dal chilla with mint chutney");
    const mintChutney = chilla.find((i) => /chutney/i.test(i.name));
    assert.ok(mintChutney, JSON.stringify(chilla));
    assert.equal(mintChutney.grams, 30);

    const shake = await typed("1 scoop whey protein with 250ml toned milk");
    const whey = shake.find((i) => /whey/i.test(i.name));
    assert.ok(whey, JSON.stringify(shake));
    assert.equal(whey.grams, 30);
    assert.ok(whey.macrosPer100g.protein >= 75, `expected >=75g P/100g, got ${whey.macrosPer100g.protein}`);
    assert.ok(whey.macrosPer100g.carbs <= 10, `expected <=10g C/100g, got ${whey.macrosPer100g.carbs}`);

    await server.close();
  });

  test("a renamed photo dish is logged under the user's name for it", async () => {
    const ai = fakeAi([
      { isFood: true, name: "masala chai", items: [{ name: "masala chai", grams: 150, confidence: 0.9 }], alternatives: ["black coffee"], confidence: 0.9 },
    ]);
    const server = await makeServer(ai);
    const res = await server.call("POST", "/v1/analyze/photo", {
      body: personalPhotoForm({ renames: { "masala chai": "black coffee" } }),
    });
    assert.equal(res.status, 200, JSON.stringify(res.json));
    assert.equal(res.json.name, "Black Coffee");
    assert.match((res.json.items as Item[])[0].name, /coffee/i);
    assert.deepEqual(res.json.alternatives, [], "the new name isn't offered as its own alternative");
    await server.close();
  });

  test("auto-detects a nutrition label photo (per-100g and per-serving with count)", async () => {
    const ai = fakeAi([
      {
        isFood: true,
        kind: "label",
        name: "Amul Protein Lassi",
        label: {
          productName: "Amul Protein Lassi",
          basis: "per_100g",
          servingGrams: 200,
          count: 1,
          energyKcal: 54,
          proteinG: 7.5,
          carbsG: 4.5,
          fatG: 0.5,
          sugarG: 3.0,
          sodiumMg: 45,
        },
        items: [],
        alternatives: [],
        confidence: 0.95,
      },
      {
        isFood: true,
        kind: "label",
        name: "Protein Bar",
        label: {
          productName: "Protein Bar",
          basis: "per_serving",
          servingGrams: 50,
          count: 2,
          energyKcal: 200,
          proteinG: 20,
          carbsG: 18,
          fatG: 6,
          fiberG: 5,
        },
        items: [],
        alternatives: [],
        confidence: 0.92,
      },
    ]);
    const server = await makeServer(ai);

    const res1 = await server.call("POST", "/v1/analyze/photo", { body: photoForm() });
    assert.equal(res1.status, 200, JSON.stringify(res1.json));
    assert.equal(res1.json.name, "Amul Protein Lassi");
    assert.equal(res1.json.items.length, 1);
    assert.equal(res1.json.items[0].grams, 200);
    assert.equal(res1.json.items[0].macrosPer100g.protein, 7.5);
    assert.equal(res1.json.items[0].macrosPer100g.calories, 52.5);
    assert.equal(ai.prompts.length, 1, "label does not trigger second look");

    const res2 = await server.call("POST", "/v1/analyze/photo", { body: photoForm() });
    assert.equal(res2.status, 200, JSON.stringify(res2.json));
    assert.equal(res2.json.items[0].grams, 100);
    assert.equal(res2.json.items[0].macrosPer100g.calories, 412);
    assert.equal(res2.json.items[0].macrosPer100g.protein, 40);
    await server.close();
  });

  test("auto-detects kitchen scale weight and unit (e.g. oz, kg) without clamping", async () => {
    const ai = fakeAi([
      {
        isFood: true,
        kind: "food",
        name: "chicken breast",
        scale: { value: 6, unit: "oz" },
        items: [{ name: "chicken breast", grams: 150, confidence: 0.9 }],
        alternatives: [],
        confidence: 0.9,
      },
      {
        isFood: true,
        kind: "food",
        name: "watermelon",
        scale: { value: 1.2, unit: "kg" },
        items: [{ name: "watermelon", grams: 1200, confidence: 0.9 }],
        alternatives: [],
        confidence: 0.9,
      },
    ]);
    const server = await makeServer(ai);

    const res1 = await server.call("POST", "/v1/analyze/photo", { body: photoForm() });
    assert.equal(res1.status, 200, JSON.stringify(res1.json));
    assert.equal(res1.json.items[0].grams, 170);

    const res2 = await server.call("POST", "/v1/analyze/photo", { body: photoForm() });
    assert.equal(res2.status, 200, JSON.stringify(res2.json));
    assert.equal(res2.json.items[0].grams, 1200);
    assert.equal(res2.json.items[0].review, undefined);
    assert.equal(ai.prompts.length, 2, "scale reading skips >800g second look");
    await server.close();
  });

  test("auto-detects discrete piece count for countable foods", async () => {
    const ai = fakeAi([
      {
        isFood: true,
        kind: "food",
        name: "bananas",
        items: [{ name: "banana", pieces: 2, confidence: 0.95 }],
        alternatives: [],
        confidence: 0.95,
      },
    ]);
    const server = await makeServer(ai);
    const res = await server.call("POST", "/v1/analyze/photo", { body: photoForm() });
    assert.equal(res.status, 200, JSON.stringify(res.json));
    assert.equal(res.json.items[0].grams, 236);
    await server.close();
  });

  test("auto-detects barcode from photo and falls back to label if barcode lookup misses", async () => {
    const ai = fakeAi([
      {
        isFood: true,
        kind: "barcode",
        name: "Oats",
        barcode: "8901234567890",
        items: [],
        alternatives: [],
        confidence: 0.95,
      },
      {
        isFood: true,
        kind: "barcode",
        name: "Unknown Pack",
        barcode: "0000000000000",
        label: {
          productName: "Local Snack",
          basis: "per_100g",
          servingGrams: 40,
          energyKcal: 500,
          proteinG: 10,
          carbsG: 60,
          fatG: 24,
        },
        items: [],
        alternatives: [],
        confidence: 0.9,
      },
    ]);
    const server = await makeServer(ai);
    await server.cache.set("barcode:8901234567890", {
      barcode: "8901234567890",
      name: "Rolled Oats",
      fullName: "Brand - Rolled Oats",
      servingGrams: 40,
      macrosPer100g: { protein: 13, carbs: 66, fat: 7 },
      macrosPerServing: { protein: 5.2, carbs: 26.4, fat: 2.8 },
      nutrients: { energy: 380, protein: 13, totalLipidFat: 7, carbohydrateByDifference: 66 },
      caloriesPer100g: 380,
      caloriesPerServing: 152,
      cachedAt: Date.now(),
    });

    const res1 = await server.call("POST", "/v1/analyze/photo", { body: photoForm() });
    assert.equal(res1.status, 200, JSON.stringify(res1.json));
    assert.equal(res1.json.name, "Rolled Oats");
    assert.equal(res1.json.items[0].grams, 40);
    assert.equal(res1.json.items[0].foodIdentity.source, "off");

    const realFetch = globalThis.fetch;
    globalThis.fetch = () => Promise.resolve(new Response(JSON.stringify({ status: 0 }), { status: 404 }));
    try {
      const res2 = await server.call("POST", "/v1/analyze/photo", { body: photoForm() });
      assert.equal(res2.status, 200, JSON.stringify(res2.json));
      assert.equal(res2.json.name, "Local Snack");
      assert.equal(res2.json.items[0].grams, 40);
    } finally {
      globalThis.fetch = realFetch;
    }
    await server.close();
  });

  test("caches photo recognition by SHA-256 bytes while still applying personal renames/portions", async () => {
    const ai = fakeAi([
      {
        isFood: true,
        kind: "food",
        name: "paneer curry",
        items: [{ id: "indb:ASC215", name: "paneer curry", grams: 180, confidence: 0.9 }],
        alternatives: [],
        confidence: 0.9,
      },
    ]);
    const server = await makeServer(ai);
    const largeBytes = new Uint8Array(2048).fill(0xab);
    largeBytes[0] = 0xff;
    largeBytes[1] = 0xd8;

    const makeLargeForm = (personal?: Record<string, unknown>) => {
      const form = new FormData();
      form.append("photo", new File([largeBytes], "meal.jpg", { type: "image/jpeg" }));
      if (personal) form.append("personal", JSON.stringify(personal));
      return form;
    };

    const first = await server.call("POST", "/v1/analyze/photo", { body: makeLargeForm() });
    assert.equal(first.status, 200, JSON.stringify(first.json));
    assert.equal(ai.prompts.length, 1);
    assert.equal(first.json.items[0].grams, 180);

    // Identical bytes + updated personal portions/renames should hit cache (0 extra AI calls).
    const second = await server.call("POST", "/v1/analyze/photo", {
      body: makeLargeForm({ renames: { "paneer curry": "tofu" }, portions: { tofu: 220 } }),
    });
    assert.equal(second.status, 200, JSON.stringify(second.json));
    assert.equal(ai.prompts.length, 1, "second upload of identical bytes skips Gemini");
    assert.match(second.json.items[0].name.toLowerCase(), /tofu/);
    assert.equal(second.json.items[0].grams, 220);

    // Client hash pre-check resolves without sending photo bytes at all.
    const sha256 = createHash("sha256").update(largeBytes).digest("hex");
    const precheck = await server.call("POST", "/v1/analyze/photo/check-hash", {
      body: { sha256, personal: { renames: { "paneer curry": "tofu" }, portions: { tofu: 220 } } },
    });
    assert.equal(precheck.status, 200);
    assert.equal(precheck.json.hit, true);
    assert.equal(precheck.json.analysis.items[0].grams, 220);
    assert.equal(ai.prompts.length, 1);

    const missCheck = await server.call("POST", "/v1/analyze/photo/check-hash", {
      body: { sha256: "f".repeat(64) },
    });
    assert.equal(missCheck.status, 200);
    assert.equal(missCheck.json.hit, false);

    await server.close();
  });
});
