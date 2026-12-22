import assert from "node:assert/strict";
import path from "node:path";
import { describe, test } from "node:test";
import { indiaFoodToFood, loadIndiaStore } from "../src/food/india/indiaStore";
import { nameVariants, tokens } from "../src/food/india/names";
import parseDescription from "../src/food/meal/parseDescription";
import { applyCorrectionRules } from "../src/food/meal/applyCorrection";
import { pinnedFdcId } from "../src/food/fdc/queryPins";
import { amountParts } from "../../shared/food/foodUnits";

const store = await loadIndiaStore(path.join(import.meta.dirname, "..", "data", "food"));

/** The food a name resolves to: alias first, then the matcher, as the food service does. */
function resolve(query: string): string | null {
  const alias = store.alias(query);
  if (alias) return alias.kind === "india" ? alias.food.id : `fdc:${String(alias.fdcId)}`;
  return store.match(query)?.food.id ?? null;
}

describe("indian food names", () => {
  test("Hindi and English names, and spellings, fold together", () => {
    assert.deepEqual(tokens("Aloo Gobi"), tokens("potato cauliflower"));
    assert.deepEqual(tokens("chapatti"), tokens("roti"));
    assert.deepEqual(tokens("khichri"), tokens("Khichdi"));
    assert.deepEqual(tokens("2 bowls of dahi"), ["2", "curd"]);
    assert.deepEqual(tokens("almonds"), ["almond"]);
  });

  test("bracketed and slash names are each a variant", () => {
    assert.deepEqual(nameVariants("Plain parantha/paratha"), ["Plain parantha", "Plain paratha"]);
    assert.deepEqual(nameVariants("Potato cauliflower (Aloo gobhi)"), ["Potato cauliflower", "Aloo gobhi"]);
    assert.deepEqual(nameVariants("Curd rice (Dahi bhaat/Dahi chawal)"), ["Curd rice", "Dahi bhaat", "Dahi chawal"]);
  });
});

describe("indian food matching", () => {
  const expected: Record<string, string> = {
    roti: "indb:ASC096",
    chapati: "indb:ASC096",
    "aloo paratha": "indb:ASC098",
    rice: "indb:ASC113",
    "jeera rice": "indb:BFP134",
    khichdi: "indb:BFP144",
    dal: "indb:ASC155",
    "moong dal": "indb:ASC151",
    rajma: "indb:ASC165",
    chole: "indb:ASC162",
    "chana masala": "indb:ASC162",
    sambar: "indb:ASC167",
    idli: "indb:ASC144",
    "masala dosa": "indb:ASC146",
    poha: "indb:BFP044",
    "aloo gobi": "indb:ASC171",
    "palak paneer": "indb:ASC215",
    "paneer butter masala": "indb:ASC222",
    "baingan bharta": "indb:ASC177",
    bhindi: "indb:BFP269",
    "chicken curry": "indb:ASC240",
    "fish fry": "indb:ASC247",
    "egg bhurji": "indb:ASC059",
    egg: "fdc:173424",
    "boiled egg": "fdc:173424",
    paneer: "ifct:L003",
    milk: "ifct:L002",
    curd: "fdc:171284",
    banana: "ifct:E012",
    "gulab jamun": "indb:ASC348",
    tea: "indb:ASC001",
    // by words alone "butter naan" logged a stick of butter.
    "butter naan": "indb:ASC142",
    "garlic naan": "indb:ASC142",
  };
  for (const [query, id] of Object.entries(expected)) {
    test(`"${query}" resolves to ${id}`, () => {
      assert.equal(resolve(query), id);
    });
  }

  test("a regional name only matches whole: IFCT's Bengali chhana (paneer) doesn't catch chole", () => {
    assert.notEqual(store.match("chole")?.food.id, "ifct:L003");
    assert.equal(store.match("jalebi"), null);
  });

  test("raw grains, pulses and meat are only matched when raw is asked for", () => {
    assert.equal(store.match("bengal gram dal")?.food.raw, undefined);
    assert.equal(store.match("wheat flour atta")?.food.id, "ifct:A019");
  });

  test("a dish word never resolves to a raw ingredient or another kind of dish", () => {
    const lauki = store.match("lauki sabzi");
    assert.notEqual(lauki?.food.kind, "ingredient");
    assert.doesNotMatch(lauki?.food.name ?? "", /raita|kheer|soup|burfi/i);
  });

  test("the same query always gives the same food", () => {
    for (let i = 0; i < 3; i += 1) assert.equal(resolve("biryani"), "indb:ASC123");
  });

  test("deep-fried recipes keep only the oil the food absorbs", () => {
    const poori = store.get("indb:ASC107");
    assert.ok(poori?.fryingOilAdjusted);
    // INDB counts the whole frying pan (738 kcal, 78 g fat per 100 g); a poori is about 300 kcal.
    assert.ok((poori.nutrients.energy ?? 0) > 250 && (poori.nutrients.energy ?? 0) < 380, String(poori.nutrients.energy));
    assert.ok((poori.nutrients.totalLipidFat ?? 0) < 25);
  });

  test("strips spurious non-mushroom IFCT vitamin D2 while keeping mushroom D2 and egg D3", () => {
    const idli = store.get("indb:ASC144");
    const sambar = store.get("indb:ASC167");
    const mushroom = store.get("ifct:J004");
    const egg = store.get("ifct:M001");
    assert.ok(idli && sambar && mushroom && egg);
    assert.equal(indiaFoodToFood(idli).nutrients.vitaminDD2D3InternationalUnits, 0);
    assert.equal(indiaFoodToFood(sambar).nutrients.vitaminDD2D3InternationalUnits, 0);
    assert.ok((indiaFoodToFood(mushroom).nutrients.vitaminDD2D3InternationalUnits ?? 0) > 1000);
    assert.ok((indiaFoodToFood(egg).nutrients.vitaminDD2D3InternationalUnits ?? 0) > 20);
  });

  test("2 idli parses as 80 g (40 g each, matching foodUnits)", () => {
    const parsed = parseDescription("2 idli and 1 bowl sambar");
    assert.equal(parsed.items[0]?.name, "idli");
    assert.equal(parsed.items[0]?.grams, 80);
  });

  test("everyday biscuits, seeds, chutneys and whey protein resolve accurately (ISSUE-0076)", () => {
    assert.equal(parseDescription("1 cup chai with 2 marie biscuits").items.find((i) => /marie/i.test(i.name))?.grams, 14);
    assert.equal(parseDescription("2 biscuits").items[0]?.grams, 16);
    assert.equal(parseDescription("1 bowl oats with chia seeds and milk").items.find((i) => /chia/i.test(i.name))?.grams, 12);
    assert.equal(parseDescription("flax seeds").items[0]?.grams, 10);
    assert.equal(parseDescription("1 masala dosa with sambar and coconut chutney").items.find((i) => /chutney/i.test(i.name))?.grams, 30);
    assert.equal(parseDescription("1 katori moong dal chilla with mint chutney").items.find((i) => /chutney/i.test(i.name))?.grams, 30);
    assert.equal(resolve("whey protein"), "fdc:173180");
    assert.equal(resolve("whey isolate"), "fdc:173180");
  });

  test("boiled egg correction sets 3 eggs to 150 g and half bowl poha to 80 g (ISSUE-0077)", () => {
    const result = applyCorrectionRules(
      [{ name: "Boiled egg", grams: 100 }, { name: "Poha", grams: 200 }],
      "actually 3 boiled eggs and only half bowl poha",
    );
    assert.equal(result.understood, true);
    const egg = result.items.find((i) => /boiled egg/i.test(i.name));
    const poha = result.items.find((i) => /poha/i.test(i.name));
    assert.ok(egg && poha);
    assert.equal(egg.grams, 150);
    assert.equal(egg.pieces, 3);
    assert.equal(poha.grams, 80);
  });

  test("toned milk and grilled chicken breast avoid evaporated/skin-eaten entries (ISSUE-0079)", () => {
    assert.equal(resolve("toned milk"), "fdc:2705385");
    assert.equal(resolve("double toned milk"), "fdc:2705387");
    assert.equal(resolve("skimmed milk"), "fdc:322559");
    assert.equal(resolve("full cream milk"), "ifct:L001");
    assert.equal(resolve("grilled chicken breast"), "fdc:171534");
    assert.equal(pinnedFdcId("chicken breast, grilled"), 171534);
  });

  test("correction 'Actually 2 marie biscuits' sets 14 g / 2 pcs (ISSUE-0103)", () => {
    const result = applyCorrectionRules(
      [{ name: "Chai", grams: 240 }, { name: "Marie biscuit", grams: 200 }],
      "Actually 2 marie biscuits",
    );
    assert.equal(result.understood, true);
    const marie = result.items.find((i) => /marie/i.test(i.name));
    assert.ok(marie);
    assert.equal(marie.grams, 14);
    assert.equal(marie.pieces, 2);
    assert.deepEqual(amountParts(marie.name, marie.grams), { value: 2, unit: "piece" });
  });

  test("soaked poha recipes restore missing soaking water (not dry flakes)", () => {
    const poha = store.get("indb:BFP044");
    assert.ok(poha?.soakingWaterAdjusted);
    // INDB omits all water for 40 g dry rice flakes (295 kcal, 14.1 g fat, 55 g bowl);
    // hydrated to match sibling recipes (BFP040-043) it is ~150-160 kcal/100 g and ~104 g/bowl.
    assert.ok((poha.nutrients.energy ?? 0) > 100 && (poha.nutrients.energy ?? 0) < 175, String(poha.nutrients.energy));
    assert.ok((poha.nutrients.totalLipidFat ?? 0) < 9, String(poha.nutrients.totalLipidFat));
    assert.ok((poha.servingGrams ?? 0) >= 95 && (poha.servingGrams ?? 0) <= 130, String(poha.servingGrams));

    const vegPoha = store.get("indb:BFP045");
    assert.ok(vegPoha?.soakingWaterAdjusted);
    assert.ok((vegPoha.nutrients.energy ?? 0) > 100 && (vegPoha.nutrients.energy ?? 0) < 175, String(vegPoha.nutrients.energy));

    // Dry snacks and deep-fried cutlets must not be hydrated.
    assert.equal(store.get("indb:ASC477")?.soakingWaterAdjusted, undefined);
    assert.equal(store.get("indb:ASC367")?.soakingWaterAdjusted, undefined);
    assert.equal(store.get("indb:ASC052")?.soakingWaterAdjusted, undefined);

    // A bowl of fluffy cooked poha weighs ~160 g, not 250 g (generic liquid bowl).
    const parsed = parseDescription("1 bowl poha");
    assert.equal(parsed.items[0]?.grams, 160);
  });

  test("common cooked staple dishes stay within sane kcal/100 g bounds", () => {
    const bounds: Record<string, [number, number]> = {
      rice: [90, 160],
      "jeera rice": [100, 180],
      khichdi: [45, 160],
      dal: [45, 150],
      "moong dal": [40, 150],
      rajma: [80, 180],
      chole: [80, 190],
      sambar: [50, 130],
      idli: [100, 180],
      poha: [100, 175],
      "vegetable poha": [100, 175],
      "sprouted moong poha": [90, 160],
      biryani: [120, 220],
      oats: [50, 140],
      roti: [180, 320],
    };
    for (const [query, [min, max]] of Object.entries(bounds)) {
      const id = resolve(query);
      assert.ok(id, `"${query}" did not resolve`);
      const food = store.get(id);
      assert.ok(food, `"${query}" resolved to missing id ${id}`);
      const kcal = food.nutrients.energy ?? 0;
      assert.ok(kcal >= min && kcal <= max, `${query} (${id}): ${kcal} kcal/100g outside [${min}, ${max}]`);
    }
  });

  test("recipes carry amino acids worked out from IFCT", () => {
    const roti = store.get("indb:ASC096");
    assert.ok(roti);
    assert.ok((roti.nutrients.leucine ?? 0) > 0);
    assert.ok((roti.aminoCoverage ?? 0) >= 0.5);
    // Wheat's limiting amino acid: lysine well under leucine.
    assert.ok((roti.nutrients.lysine ?? 0) < (roti.nutrients.leucine ?? 0) / 2);
  });
});
