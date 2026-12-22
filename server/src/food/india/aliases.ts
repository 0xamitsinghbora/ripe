/**
 * Common Indian food names whose food the matcher can't pick from the words
 * alone ("dal", "rice", "curd"), resolved by hand. Keys are matched after
 * normalisation (names.ts), so "Moong Daal" and "mung dal" hit the same entry.
 *
 * A value is an id in india-foods.json ("indb:ASC113", "ifct:L002"), or
 * "fdc:<id>" for a USDA row where IFCT and INDB have no such food (plain
 * curd, ghee, bread). The server refuses to start if one doesn't exist.
 *
 * Where no source has the exact dish, the closest is used and noted. Review
 * this list after rebuilding either database.
 */
export const INDIA_ALIASES: Record<string, string> = {
  // Dals. INDB has no plain toor dal: its mixed dal (toor, moong, masoor, urad) is closest.
  dal: "indb:ASC155",
  "mixed dal": "indb:ASC155",
  "toor dal": "indb:ASC155",
  "dal fry": "indb:ASC155",
  "dal tadka": "indb:ASC155",
  "yellow dal": "indb:ASC155",
  "moong dal": "indb:ASC151",
  "yellow moong dal": "indb:ASC151",
  "urad dal": "indb:ASC152",
  "masoor dal": "indb:ASC157",
  chole: "indb:ASC162",
  "chole masala": "indb:ASC162",
  "chana masala": "indb:ASC162",
  "chickpea curry": "indb:ASC162",
  "kabuli chana": "indb:BFP185",
  "kala chana": "indb:ASC161",
  rajma: "indb:ASC165",
  kadhi: "indb:ASC168",
  rasam: "indb:BFP176",

  // Rice
  rice: "indb:ASC113",
  "white rice": "indb:ASC113",
  "steamed rice": "indb:ASC113",
  "cooked rice": "indb:ASC113",
  "jeera rice": "indb:BFP134",
  biryani: "indb:ASC123",
  "chicken biryani": "fdc:2706538",

  // Breads and snacks
  // INDB has plain naan only; a butter or garlic naan is that plus a brushing
  // of butter. Matched by words alone, "butter naan" logged a stick of
  // butter.
  "butter naan": "indb:ASC142",
  "garlic naan": "indb:ASC142",
  "butter garlic naan": "indb:ASC142",
  "plain naan": "indb:ASC142",
  bread: "fdc:174925",
  "white bread": "fdc:174925",
  toast: "fdc:174925",
  vada: "indb:BFP436",
  ladoo: "indb:ASC343",
  laddu: "indb:ASC343",
  oats: "indb:ASC050",
  oatmeal: "indb:ASC050",

  // Vegetables and curries
  bhindi: "indb:BFP269",
  okra: "indb:BFP269",
  "bhindi masala": "indb:BFP269",
  "bhindi sabzi": "indb:BFP269",
  keema: "indb:ASC229",
  "keema matar": "indb:ASC229",
  raita: "indb:ASC273",
  // No plain mutton curry in INDB: do piaza is the home-style onion-tomato one.
  "mutton curry": "indb:ASC234",
  kheer: "indb:ASC282",
  halwa: "indb:ASC293",
  "paneer butter masala": "indb:ASC222",
  "paneer makhani": "indb:ASC222",
  salad: "indb:BFP301",
  "green salad": "indb:BFP301",
  sprouts: "indb:ASC259",
  "sprouts salad": "indb:ASC259",

  // Eggs: as eaten. indb:ASC056 has corrupted diluted macros (46 kcal / 4.4 g P),
  // so pin to USDA whole hard-boiled egg (150 kcal / 12.6 g P per 100 g).
  egg: "fdc:173424",
  "boiled egg": "fdc:173424",
  "ubla anda": "fdc:173424",

  // Dairy. IFCT analyses milk but not curd or ghee: USDA's are used.
  // Indian toned milk is ~3% fat (closest to fdc:2705385 3.2%); full cream is ~6% (buffalo).
  milk: "ifct:L002",
  "cow milk": "ifct:L002",
  "buffalo milk": "ifct:L001",
  "toned milk": "fdc:2705385",
  "double toned milk": "fdc:2705387",
  "skimmed milk": "fdc:322559",
  "skim milk": "fdc:322559",
  "full cream milk": "ifct:L001",
  "grilled chicken breast": "fdc:171534",
  curd: "fdc:171284",
  buttermilk: "fdc:170874",
  ghee: "fdc:171314",

  // Drinks. Neither Indian table has alcohol: USDA's. Indian whisky and rum
  // are ~42.8% (75 proof); 86 proof is USDA's lowest spirit. By words alone
  // "whisky" logged nothing and "whiskey" a whiskey sour.
  whisky: "fdc:171919",
  whiskey: "fdc:171919",
  scotch: "fdc:171919",
  rum: "fdc:171919",
  vodka: "fdc:171919",
  gin: "fdc:171919",
  beer: "fdc:168746",
  wine: "fdc:173185",
  "red wine": "fdc:173190",
  "white wine": "fdc:174837",

  // Fruit and nuts (IFCT, ripe)
  banana: "ifct:E012",
  mango: "ifct:E036",
  guava: "ifct:E028",
  orange: "ifct:E047",
  papaya: "ifct:E049",
  mosambi: "ifct:E034",
  "sweet lime": "ifct:E034",
  almond: "ifct:H001",
  badam: "ifct:H001",
  peanut: "ifct:H012",
  groundnut: "ifct:H012",
  cashew: "ifct:H005",
  walnut: "ifct:H021",

  // Supplements. fdc:173177 is a high-carb drink mix (58g P / 29g C);
  // fdc:173180 matches standard whey protein powder (78g P / 6g C).
  whey: "fdc:173180",
  "whey protein": "fdc:173180",
  "whey isolate": "fdc:173180",
  "whey protein isolate": "fdc:173180",
  "whey protein powder": "fdc:173180",
};
