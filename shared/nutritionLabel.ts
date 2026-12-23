import type { FdcRawNutrients, Food } from "./domain";
import { round1 } from "./math";
import { SODIUM_PER_SALT_GRAM } from "./plans/nutrients";

/**
 * Reads a printed nutrition table from OCR text lines, one line per
 * table row. Deterministic: no model. Written for FSSAI-style Indian labels
 * ("Nutritional information per 100 g", "Energy (kcal) 512 154 8%") and
 * works on most others: per-100 g and per-serve columns, kcal or kJ, %RDA
 * columns ignored.
 */

export type NutritionLabel = {
  /** Grams (or ml) in one serve, when printed. */
  servingGrams?: number;
  /** The table is per 100 ml: a drink. */
  liquid?: true;
  /** Everything per 100 g (or 100 ml). */
  per100g: {
    kcal: number;
    protein: number;
    carbs: number;
    fat: number;
    sugar?: number;
    addedSugar?: number;
    fiber?: number;
    saturatedFat?: number;
    transFat?: number;
    cholesterolMg?: number;
    sodiumMg?: number;
  };
};

type Field = keyof NutritionLabel["per100g"];

export const KJ_PER_KCAL = 4.184;

/** Row keyword → field. Checked in order; the first match names the row. */
const ROWS: { field: Field; match: RegExp }[] = [
  { field: "kcal", match: /\b(energy|calories|calorie|kcal)\b/ },
  { field: "addedSugar", match: /\badded\s+sugars?\b/ },
  { field: "sugar", match: /\b(total\s+)?sugars?\b/ },
  { field: "saturatedFat", match: /\bsaturat/ },
  { field: "transFat", match: /\btrans\b/ },
  { field: "cholesterolMg", match: /\bcholesterol\b/ },
  { field: "fiber", match: /\b(dietary\s+)?fib(re|er)\b/ },
  { field: "protein", match: /\bprotein/ },
  { field: "carbs", match: /\b(carbohydrates?|carbs?)\b/ },
  { field: "sodiumMg", match: /\b(sodium|salt)\b/ },
  // Last, so "saturated fat", "trans fat" and "fat-free" lines are taken above.
  { field: "fat", match: /\b(total\s+)?fats?\b/ },
];

/** Rows that look like a nutrient but aren't one we read. */
const SKIP_ROW = /\b(mono|poly)\s*-?\s*unsaturated\b|\bomega\b|\bvitamin\b|\biron\b|\bcalcium\b|\bpotassium\b|\bingredients?\b/;

type Value = { n: number; unit?: string };

function normalize(line: string): string {
  return (
    line
      .toLowerCase()
      // Decimal commas ("6,2 g") and stray OCR glyphs.
      .replace(/(\d),(\d)/g, "$1.$2")
      .replace(/[|]/g, " ")
      .replace(/\s+/g, " ")
      .trim()
  );
}

/** Numbers on a line with their unit; %RDA values and numbers inside the row name (b12, omega 3) are left out. */
function values(text: string): Value[] {
  const out: Value[] = [];
  const re = /(?<![a-z\d.])(\d+(?:\.\d+)?)\s*(kcal|kj|mcg|µg|mg|g|ml|%)?(?![a-z\d])/g;
  for (const m of text.matchAll(re)) {
    if (m[2] === "%") continue;
    out.push({ n: Number(m[1]), unit: m[2] });
  }
  return out;
}

/** Which column holds per-100 g values (0 or 1), and whether there is one at all. */
function columns(lines: string[]): { per100Index: number | null; perServeOnly: boolean } {
  for (const line of lines) {
    const per100 = line.search(/(per|\/)\s*100\s*(g|ml|gm)\b/);
    const perServe = line.search(/\bper\s*serv(e|ing)\b/);
    if (per100 >= 0 && perServe >= 0) return { per100Index: per100 < perServe ? 0 : 1, perServeOnly: false };
    if (per100 >= 0) return { per100Index: 0, perServeOnly: false };
    if (perServe >= 0) return { per100Index: null, perServeOnly: true };
  }
  return { per100Index: 0, perServeOnly: false };
}

function servingSize(lines: string[]): number | undefined {
  for (const line of lines) {
    const m = /\bserv(?:e|ing)\s*(?:size)?\D{0,12}?(\d+(?:\.\d+)?)\s*(g|gm|ml)\b/.exec(line);
    if (m) {
      const grams = Number(m[1]);
      if (grams > 0 && grams <= 1000) return grams;
    }
  }
  return undefined;
}

/** The energy on a line, in kcal: the kcal figure if printed, else kJ converted. */
function energyKcal(text: string, vals: Value[], index: number): number | undefined {
  const kcal = vals.filter((v) => v.unit === "kcal");
  if (kcal.length > 0) return (kcal[index] ?? kcal[0]).n;
  const kj = vals.filter((v) => v.unit === "kj");
  if (kj.length > 0) return (kj[index] ?? kj[0]).n / KJ_PER_KCAL;
  const plain = vals.filter((v) => !v.unit);
  const value: Value | undefined = plain.at(index) ?? plain.at(0);
  if (!value) return undefined;
  // "Energy (kJ) 2140": the unit is in the row name.
  return /\bkj\b/.test(text) && !/\bkcal\b/.test(text) ? value.n / KJ_PER_KCAL : value.n;
}

function inMg(field: Field, value: Value, isSalt: boolean): number {
  const mg = value.unit === "g" ? value.n * 1000 : value.unit === "mcg" || value.unit === "µg" ? value.n / 1000 : value.n;
  // Convert table salt to elemental sodium using the shared Na/NaCl ratio (393 mg/g).
  if (field === "sodiumMg" && isSalt) return value.unit === "mg" ? mg * (SODIUM_PER_SALT_GRAM / 1000) : value.n * SODIUM_PER_SALT_GRAM;
  return mg;
}

/**
 * The label's values per 100 g, or null when the text isn't a readable
 * nutrition table (no energy and macros, or numbers that can't be per 100 g).
 */
export function parseNutritionLabel(rawLines: string[]): NutritionLabel | null {
  const lines = rawLines.map(normalize).filter((line) => line.length > 0);
  const { per100Index, perServeOnly } = columns(lines);
  const servingGrams = servingSize(lines);
  const liquid = lines.some((line) => /(per|\/)\s*100\s*ml\b/.test(line));
  if (perServeOnly && !servingGrams) return null;
  const index = per100Index ?? 0;
  const scale = perServeOnly && servingGrams ? 100 / servingGrams : 1;

  const found: Partial<Record<Field, number>> = {};
  for (const line of lines) {
    if (SKIP_ROW.test(line)) continue;
    const row = ROWS.find((r) => r.match.test(line));
    if (!row || found[row.field] !== undefined) continue;
    // Numbers after the row name only, so "omega 3" or "b12" in a name never count.
    const at = line.search(row.match);
    const rest = line.slice(at);
    const vals = values(rest);
    if (vals.length === 0) continue;
    if (row.field === "kcal") {
      const kcal = energyKcal(rest, vals, index);
      if (kcal !== undefined) found.kcal = kcal * scale;
      continue;
    }
    const value = vals[index] ?? vals[0];
    const isMg = row.field === "sodiumMg" || row.field === "cholesterolMg";
    found[row.field] = (isMg ? inMg(row.field, value, /\bsalt\b/.test(line)) : value.n) * scale;
  }

  const macros = [found.protein, found.carbs, found.fat].filter((v) => v !== undefined).length;
  if (macros < 2) return null;
  const protein = found.protein ?? 0;
  const carbs = found.carbs ?? 0;
  const fat = found.fat ?? 0;
  const fromMacros = 4 * protein + 4 * carbs + 9 * fat;
  let kcal = found.kcal ?? fromMacros;
  // A kJ figure read as kcal: about 4.2× what the macros add up to.
  if (fromMacros > 0 && Math.abs(kcal / fromMacros - KJ_PER_KCAL) < 0.6) kcal /= KJ_PER_KCAL;

  // Per 100 g, the macros can't weigh more than 100 g, nor the energy pass pure fat's.
  if (protein + carbs + fat > 105 || kcal > 950 || kcal <= 0) return null;

  const optional = (field: Field) => (found[field] !== undefined ? { [field]: round1(found[field]) } : {});
  return {
    ...(servingGrams ? { servingGrams } : {}),
    ...(liquid ? { liquid: true as const } : {}),
    per100g: {
      kcal: Math.round(kcal),
      protein: round1(protein),
      carbs: round1(carbs),
      fat: round1(fat),
      ...optional("sugar"),
      ...optional("addedSugar"),
      ...optional("fiber"),
      ...optional("saturatedFat"),
      ...optional("transFat"),
      ...optional("cholesterolMg"),
      ...optional("sodiumMg"),
    },
  };
}

/** A label as a food record, for logging like any other food. */
export function nutritionLabelToFood(label: NutritionLabel, name: string, id: string): Food {
  const p = label.per100g;
  const nutrients: FdcRawNutrients = {
    energy: p.kcal,
    protein: p.protein,
    totalLipidFat: p.fat,
    carbohydrateByDifference: p.carbs,
    ...(p.sugar !== undefined ? { sugarsTotal: p.sugar } : {}),
    ...(p.fiber !== undefined ? { fiberTotalDietary: p.fiber } : {}),
    ...(p.saturatedFat !== undefined ? { fattyAcidsTotalSaturated: p.saturatedFat } : {}),
    ...(p.transFat !== undefined ? { fattyAcidsTotalTrans: p.transFat } : {}),
    ...(p.cholesterolMg !== undefined ? { cholesterol: p.cholesterolMg } : {}),
    ...(p.sodiumMg !== undefined ? { sodiumNa: p.sodiumMg } : {}),
  };
  return {
    identity: { source: "manual", id },
    name,
    macroNutrients: { protein: p.protein, fat: p.fat, carbs: p.carbs },
    nutrients,
  };
}

/** One OCR detection, as the on-device reader returns it. */
export type OcrBox = { bbox: { x1: number; y1: number; x2: number; y2: number }; text: string; score: number };

/**
 * Groups OCR detections into table rows by their vertical centre, each row
 * read left to right, so "Protein (g)" and its "6.2" "1.9" end up on one line.
 */
export function ocrBoxesToLines(boxes: OcrBox[], minScore = 0.1): string[] {
  const kept = boxes.filter((b) => b.score >= minScore && b.text.trim().length > 0);
  const centre = (b: OcrBox) => (b.bbox.y1 + b.bbox.y2) / 2;
  const rows: { centre: number; height: number; boxes: OcrBox[] }[] = [];
  for (const box of [...kept].sort((a, b) => centre(a) - centre(b))) {
    const height = Math.max(1, box.bbox.y2 - box.bbox.y1);
    const row = rows.at(-1);
    if (row && Math.abs(centre(box) - row.centre) <= Math.min(row.height, height) * 0.6) {
      row.boxes.push(box);
      row.centre = (row.centre * (row.boxes.length - 1) + centre(box)) / row.boxes.length;
      continue;
    }
    rows.push({ centre: centre(box), height, boxes: [box] });
  }
  return rows.map((row) =>
    row.boxes
      .sort((a, b) => a.bbox.x1 - b.bbox.x1)
      .map((b) => b.text.trim())
      .join(" ")
  );
}
