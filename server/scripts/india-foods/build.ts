/**
 * Builds data/food/india-foods.json, the Indian food database meal logging
 * resolves against before USDA:
 *
 *   npm run india-foods:build        (from server/)
 *
 * Sources (CSV in ./sources, made from the originals by extract.py):
 *
 * - IFCT 2017 (ICMR-NIN, Indian Food Composition Tables): 542 raw foods,
 *   lab-analysed, including the essential amino acids.
 * - INDB (Indian Nutrient Databank, Vispute et al. 2024): 1014 standard Indian
 *   recipes per 100 g as eaten, computed from IFCT ingredients (UK and USDA
 *   tables where IFCT has none) with yield and nutrient retention factors.
 *
 * INDB has no amino acids. Each recipe's are worked out here from its
 * ingredients: IFCT's measured amino acids per gram of protein, or a USDA
 * SR Legacy stand-in (srStandIns.ts) for UK/US ingredients, weighted by the
 * protein each ingredient brings, then applied to the recipe's protein. They
 * are kept only where measured ingredients carry half the protein or more.
 *
 * INDB's deep-fried recipes (poori, pakora, samosa, bhatura, vada...) count
 * the whole pan of frying oil as eaten: its poori is 738 kcal and 78% fat per
 * 100 g. Here only the oil the food absorbs is kept, ABSORBED_OIL_SHARE of
 * the food's own weight (fat uptake of deep-fried doughs and batters is
 * about 10-20% of their weight). The rest of the oil, with its fat, fatty
 * acids, energy and vitamins E and K, is taken out, and the recipe's weight
 * (worked out from INDB's own fat balance) shrinks by it. Spoonfuls of oil
 * for shallow frying are eaten and stay.
 *
 * Every amount is written in grams per 100 g, under its `FdcRawNutrients`
 * name, so a food here builds a meal item exactly like an FDC food.
 */
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { FdcRawNutrients } from "../../../shared/domain";
import { decodeNutrientBlock, readNutrientRow } from "../../src/food/fdc/binary";
import type { FdcTextIndex } from "../../src/food/fdc/indexFormat";
import type { IndiaFood, IndiaFoodDatabase } from "../../src/food/india/types";
import { forEachCsvRecord } from "../food-db/csv";
import { NO_PROTEIN_WEIGHT, SR_STAND_INS } from "./srStandIns";

const HERE = import.meta.dirname;
const SOURCES = path.join(HERE, "sources");
const FOOD_DIR = path.join(HERE, "..", "..", "data", "food");
const OUT = path.join(FOOD_DIR, "india-foods.json");

type Row = Record<string, string>;

function readCsv(file: string, header: (h: string) => string = (h) => h): Row[] {
  const rows: Row[] = [];
  let keys: string[] = [];
  forEachCsvRecord(readFileSync(path.join(SOURCES, file)), (fields, count) => {
    const values = fields.slice(0, count);
    if (keys.length === 0) {
      keys = values.map(header);
      return;
    }
    rows.push(Object.fromEntries(keys.map((k, i) => [k, values[i] ?? ""])));
  });
  return rows;
}

/** A number, or undefined for blanks and the UK table's "N", "Tr", "NA". */
function num(value: string | undefined): number | undefined {
  if (value === undefined || value.trim() === "") return undefined;
  if (value.trim() === "Tr") return 0;
  const n = Number(value);
  return Number.isFinite(n) ? n : undefined;
}

/** 4 significant figures keeps the file small without losing anything real. */
function round(n: number): number {
  return n === 0 ? 0 : Number(n.toPrecision(4));
}

function clean(nutrients: Partial<Record<keyof FdcRawNutrients, number | undefined>>): FdcRawNutrients {
  const out: FdcRawNutrients = {};
  for (const [k, v] of Object.entries(nutrients) as [keyof FdcRawNutrients, number | undefined][]) {
    if (v !== undefined && Number.isFinite(v) && v >= 0) out[k] = round(v);
  }
  return out;
}

const KJ_PER_KCAL = 4.184;
const IU_PER_GRAM_VITAMIN_D = 40e6;
const AMINO_FIELDS = [
  ["his", "histidine"],
  ["ile", "isoleucine"],
  ["leu", "leucine"],
  ["lys", "lysine"],
  ["met", "methionine"],
  ["cys", "cystine"],
  ["phe", "phenylalanine"],
  ["tyr", "tyrosine"],
  ["thr", "threonine"],
  ["trp", "tryptophan"],
  ["val", "valine"],
  ["arg", "arginine"],
  ["ala", "alanine"],
  ["asp", "asparticAcid"],
  ["glu", "glutamicAcid"],
  ["gly", "glycine"],
  ["pro", "proline"],
  ["ser", "serine"],
] as const satisfies readonly (readonly [string, keyof FdcRawNutrients])[];
type AminoField = (typeof AMINO_FIELDS)[number][1];

// --- IFCT 2017 ---------------------------------------------------------------------

/** Food groups IFCT analyses raw or dry: not what a plate holds. */
const RAW_GROUPS = new Set([
  "Cereals and Millets",
  "Grain Legumes",
  "Poultry",
  "Animal Meat",
  "Marine Fish",
  "Marine Shellfish",
  "Marine Mollusks",
  "Fresh Water Fish and Shellfish",
]);
const COOKED_WORDS = /\b(boiled|cooked|fried|roasted|steamed|curry)\b/i;

/** "A. Moricha guti; G. Rajagaro; H. Ramdana; ..." → the names, language tags dropped. */
function localNames(lang: string): string[] {
  const names = new Set<string>();
  for (const part of lang.split(";")) {
    const name = part.replace(/^\s*[A-Z][a-z]*\.\s*/, "").trim().replace(/\.$/, "");
    for (const n of name.split(",")) if (n.trim().length > 1) names.add(n.trim());
  }
  return [...names];
}

function ifctNutrients(r: Row): FdcRawNutrients {
  const g = (k: string) => num(r[k]);
  const available = g("choavldf");
  const fiber = g("fibtg");
  const retinol = g("retol") ?? 0;
  const beta = g("cartb") ?? 0;
  const alpha = g("carta") ?? 0;
  const crypto = g("crypxb") ?? 0;
  const d2 = g("ergcal");
  const d3 = g("chocal");
  const vitD = d2 !== undefined || d3 !== undefined ? (d2 ?? 0) + (d3 ?? 0) : undefined;
  const energyKj = g("enerc");
  const nutrients: Partial<Record<keyof FdcRawNutrients, number | undefined>> = {
    energy: energyKj !== undefined ? energyKj / KJ_PER_KCAL : undefined,
    water: g("water"),
    protein: g("protcnt"),
    totalLipidFat: g("fatce"),
    // FDC's carbohydrate counts fibre (by difference); IFCT's is available carbohydrate.
    carbohydrateByDifference: available !== undefined ? available + (fiber ?? 0) : undefined,
    fiberTotalDietary: fiber,
    fiberSoluble: g("fibsol"),
    fiberInsoluble: g("fibins"),
    sugarsTotal: g("fsugar"),
    starch: g("starch"),
    sucrose: g("sucs"),
    glucose: g("glus"),
    fructose: g("frus"),
    maltose: g("mals"),
    lactose: g("lactose"),
    calciumCa: g("ca"),
    ironFe: g("fe"),
    magnesiumMg: g("mg"),
    phosphorusP: g("p"),
    potassiumK: g("k"),
    sodiumNa: g("na"),
    zincZn: g("zn"),
    copperCu: g("cu"),
    manganeseMn: g("mn"),
    seleniumSe: g("se"),
    molybdenumMo: g("mo"),
    chromiumCr: g("cr"),
    thiamin: g("thia"),
    riboflavin: g("ribf"),
    niacin: g("nia"),
    pantothenicAcid: g("pantac"),
    vitaminB6: g("vitb6c"),
    biotin: g("biot"),
    folateTotal: g("folsum"),
    // Food folate only (no folic acid), so DFE equals the total.
    folateDfe: g("folsum"),
    vitaminCTotalAscorbicAcid: g("vitc"),
    retinol: g("retol"),
    caroteneBeta: g("cartb"),
    caroteneAlpha: g("carta"),
    cryptoxanthinBeta: g("crypxb"),
    vitaminARae: retinol + beta / 12 + (alpha + crypto) / 24,
    vitaminD2Ergocalciferol: d2,
    vitaminD3Cholecalciferol: d3,
    vitaminDD2D3: vitD,
    vitaminDD2D3InternationalUnits: vitD !== undefined ? vitD * IU_PER_GRAM_VITAMIN_D : undefined,
    vitaminEAlphaTocopherol: g("tocpha"),
    vitaminKPhylloquinone: g("vitk1"),
    vitaminKMenaquinone4: g("vitk2"),
    cholesterol: g("cholc"),
    fattyAcidsTotalSaturated: g("fasat"),
    fattyAcidsTotalMonounsaturated: g("fams"),
    fattyAcidsTotalPolyunsaturated: g("fapu"),
    fattyAcidsTotalTrans: g("fatrn"),
    pufa182: g("f18d2cn6"),
    pufa183: g("f18d3n3"),
    pufa205N3Epa: g("f20d5n3"),
    pufa226N3Dha: g("f22d6n3"),
  };
  for (const [col, field] of AMINO_FIELDS) nutrients[field] = g(col);
  return clean(nutrients);
}

const ifctRows = readCsv("ifct2017_compositions.csv", (h) => h.split("; ")[1] ?? h);
const ifctByCode = new Map<string, Row>(ifctRows.map((r) => [r.code, r]));
const ifctFoods: IndiaFood[] = ifctRows.map((r) => {
  const raw = RAW_GROUPS.has(r.grup) && !COOKED_WORDS.test(r.name);
  const names = localNames(r.lang);
  return {
    id: `ifct:${r.code}`,
    source: "ifct",
    name: r.name,
    ...(names.length > 0 ? { localNames: names } : {}),
    kind: "ingredient",
    ...(raw ? { raw: true as const } : {}),
    nutrients: ifctNutrients(r),
  };
});

// --- USDA SR Legacy stand-ins (amino acids for UK/US recipe ingredients) -------------

function loadSrAminos(): Map<string, { protein: number; aminos: Partial<Record<AminoField, number>> }> {
  const block = decodeNutrientBlock(readFileSync(path.join(FOOD_DIR, "fdc-nutrients.bin")));
  const index = JSON.parse(readFileSync(path.join(FOOD_DIR, "fdc-index.bin"), "utf8")) as FdcTextIndex;
  const SR_LEGACY = 1;
  const wanted = new Set(Object.values(SR_STAND_INS));
  const found = new Map<string, { protein: number; aminos: Partial<Record<AminoField, number>> }>();
  for (let row = 0; row < block.foodCount; row += 1) {
    const name = index.names[row];
    if (!wanted.has(name) || block.dataTypes[row] !== SR_LEGACY || found.has(name)) continue;
    const n = readNutrientRow(block, row);
    if (n.leucine === undefined) continue;
    const aminos: Partial<Record<AminoField, number>> = {};
    for (const [, field] of AMINO_FIELDS) if (n[field] !== undefined) aminos[field] = n[field];
    found.set(name, { protein: n.protein ?? 0, aminos });
  }
  const missing = [...wanted].filter((n) => !found.has(n));
  if (missing.length > 0) throw new Error(`SR Legacy stand-ins not found (with amino acids): ${missing.join("; ")}`);
  return found;
}

// --- INDB recipes ------------------------------------------------------------------

/** Rough grams per household unit: only weights ingredients' protein for the amino acid profile. */
const UNIT_GRAMS: Record<string, number> = { g: 1, ml: 1, tsp: 5, tbsp: 15, C: 240, sprig: 1, nos: 50, pinch: 0.3, drops: 0.05, sheet: 3 };

const srAminos = loadSrAminos();
const otherTables = new Map<string, Row>();
for (const file of ["indb_uk_fct.csv", "indb_us_fct.csv"]) for (const r of readCsv(file)) otherTables.set(r.food_code, r);

type AminoSource = { protein: number; aminos: Partial<Record<AminoField, number>> };

/** Protein and (if measured) amino acids per 100 g of an INDB ingredient. */
function ingredientProfile(code: string): AminoSource | null {
  const ifct = ifctByCode.get(code);
  if (ifct) {
    const aminos: Partial<Record<AminoField, number>> = {};
    for (const [col, field] of AMINO_FIELDS) {
      const v = num(ifct[col]);
      if (v !== undefined && v > 0) aminos[field] = v;
    }
    return { protein: num(ifct.protcnt) ?? 0, aminos };
  }
  const other = otherTables.get(code);
  if (!other) return null;
  const stand = SR_STAND_INS[code];
  const sr = stand ? srAminos.get(stand) : undefined;
  const protein = num(other.protein_g) ?? 0;
  if (!sr || sr.protein <= 0) return { protein, aminos: {} };
  // The stand-in's profile per gram of protein, on this ingredient's protein.
  const aminos: Partial<Record<AminoField, number>> = {};
  for (const [field, v] of Object.entries(sr.aminos) as [AminoField, number][]) aminos[field] = (v / sr.protein) * protein;
  return { protein, aminos };
}

const ingredientsByRecipe = new Map<string, Row[]>();
for (const r of readCsv("indb_recipes.csv")) {
  const list = ingredientsByRecipe.get(r.recipe_code) ?? [];
  list.push(r);
  ingredientsByRecipe.set(r.recipe_code, list);
}

/** Amino acids per 100 g of a recipe with `protein` g per 100 g, and the share measured. */
function recipeAminos(code: string, protein: number): { aminos: Partial<Record<AminoField, number>>; coverage: number } {
  let totalProtein = 0;
  const proteinWith: Partial<Record<AminoField, number>> = {};
  const aminoSum: Partial<Record<AminoField, number>> = {};
  for (const ing of ingredientsByRecipe.get(code) ?? []) {
    if (NO_PROTEIN_WEIGHT.has(ing.food_code)) continue;
    const grams = (num(ing.amount) ?? 0) * (UNIT_GRAMS[ing.unit] ?? 0);
    const profile = ingredientProfile(ing.food_code);
    if (!profile || grams <= 0) continue;
    const p = (profile.protein * grams) / 100;
    totalProtein += p;
    for (const [field, v] of Object.entries(profile.aminos) as [AminoField, number][]) {
      proteinWith[field] = (proteinWith[field] ?? 0) + p;
      aminoSum[field] = (aminoSum[field] ?? 0) + (v * grams) / 100;
    }
  }
  if (totalProtein <= 0 || protein <= 0) return { aminos: {}, coverage: 0 };
  const coverage = (proteinWith.leucine ?? 0) / totalProtein;
  const aminos: Partial<Record<AminoField, number>> = {};
  for (const [, field] of AMINO_FIELDS) {
    const withIt = proteinWith[field] ?? 0;
    if (withIt / totalProtein >= 0.5) aminos[field] = ((aminoSum[field] ?? 0) / withIt) * protein;
  }
  return { aminos, coverage };
}

const MG = 1e-3;
const UG = 1e-6;

// --- Deep-frying oil ---------------------------------------------------------------

/** Oil a deep-fried food keeps, as a share of its own (non-oil) weight. */
const ABSORBED_OIL_SHARE = 0.15;
/** Frying medium above this many grams is a pan for deep frying, not a spoonful eaten. */
const DEEP_FRY_MIN_GRAMS = 100;
const OIL_DENSITY = 0.92;
const FRYING = /fry|frying|deep/i;

type OilKey =
  | "totalLipidFat"
  | "fattyAcidsTotalSaturated"
  | "fattyAcidsTotalMonounsaturated"
  | "fattyAcidsTotalPolyunsaturated"
  | "energy"
  | "vitaminEAlphaTocopherol"
  | "vitaminKPhylloquinone";

/** Per gram of a frying medium: fat-side nutrients (energy in kcal). */
function oilPerGram(code: string): Record<OilKey, number> & { fat: number } {
  const ifct = ifctByCode.get(code);
  if (ifct) {
    const n = ifctNutrients(ifct);
    const fat = (n.totalLipidFat ?? 100) / 100;
    return {
      fat,
      totalLipidFat: fat,
      fattyAcidsTotalSaturated: (n.fattyAcidsTotalSaturated ?? 0) / 100,
      fattyAcidsTotalMonounsaturated: (n.fattyAcidsTotalMonounsaturated ?? 0) / 100,
      fattyAcidsTotalPolyunsaturated: (n.fattyAcidsTotalPolyunsaturated ?? 0) / 100,
      energy: (n.energy ?? 900) / 100,
      vitaminEAlphaTocopherol: (n.vitaminEAlphaTocopherol ?? 0) / 100,
      vitaminKPhylloquinone: (n.vitaminKPhylloquinone ?? 0) / 100,
    };
  }
  const o = otherTables.get(code);
  const v = (k: string, unit: number) => ((o ? num(o[k]) : undefined) ?? 0) * unit / 100;
  const fat = o ? v("fat_g", 1) || 1 : 1;
  return {
    fat,
    totalLipidFat: fat,
    fattyAcidsTotalSaturated: v("sfa_mg", MG),
    fattyAcidsTotalMonounsaturated: v("mufa_mg", MG),
    fattyAcidsTotalPolyunsaturated: v("pufa_mg", MG),
    energy: o ? v("energy_kcal", 1) || 9 : 9,
    vitaminEAlphaTocopherol: v("vite_mg", MG),
    vitaminKPhylloquinone: v("vitk1_ug", UG),
  };
}

/** Grams of fat per 100 g of an ingredient, from whichever table it comes from. */
function ingredientFat(code: string): number {
  const ifct = ifctByCode.get(code);
  if (ifct) return num(ifct.fatce) ?? 0;
  return num(otherTables.get(code)?.fat_g) ?? 0;
}

/**
 * Takes the unabsorbed deep-frying oil out of a recipe's per-100 g values.
 * Returns the factor its weight per serving shrinks by, or null when the
 * recipe isn't deep fried (or its numbers don't add up, which is reported).
 */
function removeFryingOil(code: string, name: string, n: FdcRawNutrients): number | null {
  const ingredients = ingredientsByRecipe.get(code) ?? [];
  let oil = 0;
  let oilFat = 0;
  const removedPerGram: Partial<Record<OilKey, number>> = {};
  let otherGrams = 0;
  let otherFat = 0;
  const media: { grams: number; profile: ReturnType<typeof oilPerGram> }[] = [];
  for (const ing of ingredients) {
    const unitGrams = UNIT_GRAMS[ing.unit] ?? 0;
    const frying = FRYING.test(`${ing.amount_org} ${ing.ingredient_name_org}`);
    const grams = (num(ing.amount) ?? 0) * unitGrams * (frying && ing.unit === "ml" ? OIL_DENSITY : 1);
    if (frying && grams >= DEEP_FRY_MIN_GRAMS) {
      media.push({ grams, profile: oilPerGram(ing.food_code) });
    } else {
      otherGrams += grams;
      otherFat += (ingredientFat(ing.food_code) * grams) / 100;
    }
  }
  if (media.length === 0) return null;
  for (const m of media) {
    oil += m.grams;
    oilFat += m.grams * m.profile.fat;
  }

  const fatPer100 = n.totalLipidFat ?? 0;
  // INDB's cooked weight, from its fat: the recipe's fat over its fat per gram.
  const weight = fatPer100 > 0 ? (100 * (otherFat + oilFat)) / fatPer100 : 0;
  const absorbed = ABSORBED_OIL_SHARE * otherGrams;
  const removed = oil - absorbed;
  if (weight <= oil || removed <= 0) {
    console.warn(`  frying oil: ${code} ${name}: numbers don't add up (weight ${weight.toFixed(0)} g, oil ${oil.toFixed(0)} g), left as INDB has it`);
    return null;
  }
  for (const m of media) {
    for (const k of Object.keys(m.profile) as (OilKey | "fat")[]) {
      if (k === "fat") continue;
      removedPerGram[k] = (removedPerGram[k] ?? 0) + (m.profile[k] * m.grams) / oil;
    }
  }

  const newWeight = weight - removed;
  const factor = weight / newWeight;
  for (const k of Object.keys(n) as (keyof FdcRawNutrients)[]) {
    const v = n[k];
    if (v === undefined) continue;
    const fromOil = k in removedPerGram ? ((removedPerGram[k as OilKey] ?? 0) * removed * 100) / newWeight : 0;
    n[k] = round(Math.max(0, v * factor - fromOil));
  }
  return factor;
}

// --- Soaking water for dry rice flakes (poha) --------------------------------------

/**
 * Water per gram of dry rice flakes (A011), matching INDB's own sibling grain
 * breakfast recipes (BFP040-BFP043: 100 ml water per 40 g dry grain).
 */
const SOAKING_WATER_RATIO = 2.5;
const RICE_FLAKES_CODE = "A011";
const SOAKING_LIQUID_CODES = new Set(["K505", "L001", "L002", "L520"]);
const POHA_NAME = /\bpoha\b/i;

/**
 * Restores missing soaking water in cooked poha recipes made from dry rice
 * flakes (INDB BFP044 omits all water, giving 295 kcal/100 g and a 55 g bowl).
 * Returns the factor nutrients scale by (oldWeight / newWeight), or null.
 */
function addSoakingWater(code: string, name: string, n: FdcRawNutrients): number | null {
  if (!POHA_NAME.test(name)) return null;
  const ingredients = ingredientsByRecipe.get(code) ?? [];
  let flakes = 0;
  let liquid = 0;
  let totalFat = 0;
  for (const ing of ingredients) {
    const grams = (num(ing.amount) ?? 0) * (UNIT_GRAMS[ing.unit] ?? 0);
    if (ing.food_code === RICE_FLAKES_CODE) flakes += grams;
    if (SOAKING_LIQUID_CODES.has(ing.food_code)) liquid += grams;
    totalFat += (ingredientFat(ing.food_code) * grams) / 100;
  }
  if (flakes <= 0) return null;
  const added = SOAKING_WATER_RATIO * flakes - liquid;
  if (added <= 0) return null;

  const fatPer100 = n.totalLipidFat ?? 0;
  // INDB's cooked weight, from its fat balance (same basis as removeFryingOil).
  const weight = fatPer100 > 0 ? (100 * totalFat) / fatPer100 : 0;
  if (weight <= 0) return null;

  const newWeight = weight + added;
  const factor = weight / newWeight;
  for (const k of Object.keys(n) as (keyof FdcRawNutrients)[]) {
    const v = n[k];
    if (v === undefined) continue;
    n[k] = round(v * factor);
  }
  return factor;
}

const indbFoods: IndiaFood[] = readCsv("indb_indb.csv").map((r) => {
  const g = (k: string) => num(r[k]);
  const scaled = (k: string, factor: number) => {
    const v = g(k);
    return v !== undefined ? v * factor : undefined;
  };
  const mg = (k: string) => scaled(k, MG);
  const ug = (k: string) => scaled(k, UG);
  const protein = g("protein_g") ?? 0;
  const fiber = g("fibre_g");
  const carbs = g("carb_g");
  const d2 = ug("vitd2_ug");
  const d3 = ug("vitd3_ug");
  const vitD = d2 !== undefined || d3 !== undefined ? (d2 ?? 0) + (d3 ?? 0) : undefined;
  const { aminos, coverage } = recipeAminos(r.food_code, protein);

  const name = r.food_name.replace(/\s+/g, " ").trim();
  const nutrients = clean({
      energy: g("energy_kcal"),
      protein,
      totalLipidFat: g("fat_g"),
      // INDB's carbohydrate is available carbohydrate; FDC's counts fibre.
      carbohydrateByDifference: carbs !== undefined ? carbs + (fiber ?? 0) : undefined,
      fiberTotalDietary: fiber,
      sugarsTotal: g("freesugar_g"),
      fattyAcidsTotalSaturated: mg("sfa_mg"),
      fattyAcidsTotalMonounsaturated: mg("mufa_mg"),
      fattyAcidsTotalPolyunsaturated: mg("pufa_mg"),
      cholesterol: mg("cholesterol_mg"),
      calciumCa: mg("calcium_mg"),
      phosphorusP: mg("phosphorus_mg"),
      magnesiumMg: mg("magnesium_mg"),
      sodiumNa: mg("sodium_mg"),
      potassiumK: mg("potassium_mg"),
      ironFe: mg("iron_mg"),
      copperCu: mg("copper_mg"),
      seleniumSe: ug("selenium_ug"),
      manganeseMn: mg("manganese_mg"),
      molybdenumMo: mg("molybdenum_mg"),
      chromiumCr: mg("chromium_mg"),
      zincZn: mg("zinc_mg"),
      vitaminARae: ug("vita_ug"),
      vitaminEAlphaTocopherol: mg("vite_mg"),
      vitaminD2Ergocalciferol: d2,
      vitaminD3Cholecalciferol: d3,
      vitaminDD2D3: vitD,
      vitaminDD2D3InternationalUnits: vitD !== undefined ? vitD * IU_PER_GRAM_VITAMIN_D : undefined,
      vitaminKPhylloquinone: ug("vitk1_ug"),
      vitaminKMenaquinone4: ug("vitk2_ug"),
      folateTotal: ug("folate_ug"),
      folateDfe: ug("folate_ug"),
      thiamin: mg("vitb1_mg"),
      riboflavin: mg("vitb2_mg"),
      niacin: mg("vitb3_mg"),
      pantothenicAcid: mg("vitb5_mg"),
      vitaminB6: mg("vitb6_mg"),
      biotin: ug("vitb7_ug"),
      vitaminCTotalAscorbicAcid: mg("vitc_mg"),
      ...aminos,
  });
  const shrink = removeFryingOil(r.food_code, name, nutrients);
  const hydration = shrink === null ? addSoakingWater(r.food_code, name, nutrients) : null;
  const weightFactor = (shrink ?? 1) * (hydration ?? 1);

  const kcal = g("energy_kcal") ?? 0;
  const servingKcal = g("unit_serving_energy_kcal") ?? 0;
  const servingGrams = kcal > 0 && servingKcal > 0 ? Math.round((servingKcal / kcal) * 100 / weightFactor) : undefined;

  return {
    id: `indb:${r.food_code}`,
    source: "indb" as const,
    name,
    kind: "dish" as const,
    ...(r.servings_unit && servingGrams ? { servingUnit: r.servings_unit, servingGrams } : {}),
    aminoCoverage: Math.round(coverage * 100) / 100,
    ...(shrink !== null ? { fryingOilAdjusted: true as const } : {}),
    ...(hydration !== null ? { soakingWaterAdjusted: true as const } : {}),
    nutrients,
  };
});

// --- Write -------------------------------------------------------------------------

const db: IndiaFoodDatabase = {
  formatVersion: 1,
  builtAt: new Date().toISOString(),
  sources: {
    ifct: "Longvah T. et al. Indian Food Composition Tables 2017. National Institute of Nutrition (ICMR), Hyderabad.",
    indb: "Vispute S. et al. Indian Nutrient Databank (INDB). Curr Dev Nutr 2024. github.com/lindsayjaacks/Indian-Nutrient-Databank-INDB-",
    usda: "USDA SR Legacy (2018-04), amino acid stand-ins for UK/US recipe ingredients.",
  },
  foods: [...indbFoods, ...ifctFoods].filter((f) => (f.nutrients.energy ?? 0) > 0 || (f.nutrients.protein ?? 0) > 0),
};
writeFileSync(OUT, JSON.stringify(db));

const withAminos = indbFoods.filter((f) => f.nutrients.leucine !== undefined).length;
const fried = indbFoods.filter((f) => f.fryingOilAdjusted).length;
const hydrated = indbFoods.filter((f) => f.soakingWaterAdjusted).length;
console.log(
  `india-foods: ${String(indbFoods.length)} INDB recipes (${String(withAminos)} with amino acids, ` +
    `${String(fried)} deep-fried with frying oil corrected, ` +
    `${String(hydrated)} poha recipes with soaking water restored), ` +
    `${String(ifctFoods.length)} IFCT foods -> ${OUT}`
);
