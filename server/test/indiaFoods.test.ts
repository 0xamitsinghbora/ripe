import assert from "node:assert/strict";
import path from "node:path";
import { describe, test } from "node:test";
import { loadIndiaStore } from "../src/food/india/indiaStore";
import { nameVariants, tokens } from "../src/food/india/names";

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
    egg: "indb:ASC056",
    paneer: "ifct:L003",
    milk: "ifct:L002",
    curd: "fdc:171284",
    banana: "ifct:E012",
    "gulab jamun": "indb:ASC348",
    tea: "indb:ASC001",
    // ISS-026: by words alone "butter naan" logged a stick of butter.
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

  test("recipes carry amino acids worked out from IFCT", () => {
    const roti = store.get("indb:ASC096");
    assert.ok(roti);
    assert.ok((roti.nutrients.leucine ?? 0) > 0);
    assert.ok((roti.aminoCoverage ?? 0) >= 0.5);
    // Wheat's limiting amino acid: lysine well under leucine.
    assert.ok((roti.nutrients.lysine ?? 0) < (roti.nutrients.leucine ?? 0) / 2);
  });
});
