import type { SkinConcern } from "../domain";
import { INCI_DICTIONARY, type InciEntry, type IngredientFlag } from "./inciDictionary";

export type { IngredientFlag };

export type AnalyzedIngredientItem = {
  name: string;
  normalizedKey: string;
  role: string;
  flags: IngredientFlag[];
  note?: string;
};

export type SkinIngredientAnalysisResponse = {
  method: "rules" | "ocr_plus_rules";
  recognizedCount: number;
  items: AnalyzedIngredientItem[];
  overallCaution: "low" | "moderate" | "high";
  warnings: string[];
};

export type AnalyzeIngredientsInput = {
  rawText?: string;
  ingredients?: readonly string[];
  method?: "rules" | "ocr_plus_rules";
  concerns?: readonly SkinConcern[];
  maternity?: boolean;
  /** Raises high caution when fragrance or essential oils are present. */
  fragranceFree?: boolean;
  /** Active keys already in the user's AM/PM routine (e.g. `salicylic_acid`, `niacinamide`). */
  routineActiveKeys?: readonly string[];
};

const LOOKUP = new Map<string, InciEntry>();
for (const entry of INCI_DICTIONARY) {
  LOOKUP.set(entry.key, entry);
  for (const alias of entry.aliases ?? []) {
    LOOKUP.set(alias.toLowerCase().trim(), entry);
  }
}

/** Normalizes one ingredient label for dictionary lookup. */
export function normalizeIngredientToken(token: string): string {
  return token
    .replace(/\([^)]*\)/g, " ")
    .replace(/\b\d+(\.\d+)?\s*%/g, " ")
    .replace(/[*†‡•·]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase()
    .replace(/[.;:,]+$/g, "");
}

/**
 * Splits a pasted or OCR'd INCI ingredient list into individual cleaned names,
 * stripping leading `"Ingredients:"` labels and preserving inner synonyms as fallback.
 */
export function parseIngredientList(rawText: string): string[] {
  const cleaned = rawText
    .replace(/^[\s\S]{0,20}\bingredients?\s*[:-]\s*/i, "")
    .replace(/\r?\n/g, ", ")
    .replace(/;/g, ",");

  const parts = cleaned
    .split(",")
    .map((p) => p.trim().replace(/[.;]+$/g, ""))
    .filter((p) => p.length > 0 && p.length <= 120);

  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of parts) {
    const key = normalizeIngredientToken(part);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(part);
  }
  return out.slice(0, 80);
}

function lookupEntry(rawName: string): InciEntry | undefined {
  const primary = normalizeIngredientToken(rawName);
  const direct = LOOKUP.get(primary);
  if (direct) return direct;

  // Check parenthetical synonym like "Fragrance (Parfum)" or "Water (Aqua)".
  const parenMatch = /\(([^)]+)\)/.exec(rawName);
  if (parenMatch) {
    const inner = normalizeIngredientToken(parenMatch[1]);
    const innerHit = LOOKUP.get(inner);
    if (innerHit) return innerHit;
  }

  // Fallback: match against known keys when prefixed/suffixed (e.g. "2% salicylic acid").
  for (const [key, entry] of LOOKUP) {
    if (key.length >= 6 && (primary.includes(key) || (key.length >= 10 && key.includes(primary)))) {
      return entry;
    }
  }
  return undefined;
}

const EXFOLIANT_KEYS = new Set(["salicylic_acid", "benzoyl_peroxide", "aha", "retinoid"]);

/**
 * Deterministic INCI ingredient safety & routine-conflict analyzer.
 * Zero LLM cost and works 100% offline.
 */
export function analyzeIngredients(input: AnalyzeIngredientsInput): SkinIngredientAnalysisResponse {
  const rawNames = input.ingredients?.length
    ? input.ingredients.map((s) => s.trim()).filter(Boolean)
    : parseIngredientList(input.rawText ?? "");

  const concerns = new Set(input.concerns ?? []);
  const isSensitive = concerns.has("sensitive");
  const isFragranceFree = isSensitive || input.fragranceFree === true;
  const isAcneOrOily = concerns.has("acne") || concerns.has("oily");
  const isMaternity = input.maternity === true;
  const routineActives = new Set(
    (input.routineActiveKeys ?? []).map((k) => k.trim().toLowerCase().replace(/[\s-]+/g, "_")),
  );

  const items: AnalyzedIngredientItem[] = [];
  const warnings = new Set<string>();
  let recognizedCount = 0;
  let highRisk = false;
  let moderateRisk = false;

  const routineHasExfoliant = [...routineActives].some((k) => EXFOLIANT_KEYS.has(k));

  for (const rawName of rawNames) {
    const entry = lookupEntry(rawName);
    const normalizedKey = entry?.key ?? normalizeIngredientToken(rawName);
    if (!entry) {
      items.push({
        name: rawName,
        normalizedKey,
        role: "Unlisted ingredient",
        flags: [],
      });
      continue;
    }

    recognizedCount += 1;
    const flags = new Set<IngredientFlag>(entry.flags ?? []);
    let note = entry.note;

    if (isMaternity && flags.has("maternity_caution")) {
      highRisk = true;
      warnings.add(
        "Contains an active flagged for caution during pregnancy or breastfeeding (retinoid, salicylic acid, or benzoyl peroxide). Check with your doctor.",
      );
    }

    if (entry.activeKey && routineActives.has(entry.activeKey) && EXFOLIANT_KEYS.has(entry.activeKey)) {
      flags.add("active_conflict");
      highRisk = true;
      note = note ?? "Overlaps with an active already in your routine — doubling up can irritate your barrier.";
      warnings.add(
        `Active overlap: ${entry.name} duplicates an exfoliating or acne active already in your routine.`,
      );
    } else if (
      entry.activeKey &&
      EXFOLIANT_KEYS.has(entry.activeKey) &&
      routineHasExfoliant &&
      !routineActives.has(entry.activeKey)
    ) {
      flags.add("active_conflict");
      moderateRisk = true;
      warnings.add(
        `Stacking ${entry.name} with another exfoliant/active in your routine may cause dryness or stinging. Alternate nights instead.`,
      );
    }

    if (isFragranceFree && (flags.has("fragrance") || flags.has("essential_oil"))) {
      highRisk = true;
      warnings.add(
        isSensitive
          ? "Contains fragrance or essential oil, which commonly irritates sensitive skin."
          : "Contains fragrance or essential oil, which conflicts with your fragrance-free preference.",
      );
    }
    if (isSensitive) {
      if (flags.has("drying_alcohol")) {
        moderateRisk = true;
        warnings.add("Contains drying alcohol, which may sting or weaken a sensitive skin barrier.");
      }
      if (entry.activeKey && EXFOLIANT_KEYS.has(entry.activeKey)) {
        moderateRisk = true;
        warnings.add("Contains an active ingredient while your profile includes sensitive skin.");
      }
    } else {
      if (!isFragranceFree && (flags.has("fragrance") || flags.has("essential_oil"))) {
        moderateRisk = true;
        warnings.add("Contains fragrance or essential oil — patch test if your skin reacts easily.");
      }
      if (flags.has("drying_alcohol")) {
        moderateRisk = true;
        warnings.add("Contains drying alcohol — may feel tight on dry or reactive skin.");
      }
    }

    if (isAcneOrOily && flags.has("comedogenic_risk")) {
      moderateRisk = true;
      warnings.add("Includes a richer oil or ester that can feel heavy or pore-clogging on acne-prone skin.");
    }

    items.push({
      name: entry.name,
      normalizedKey,
      role: entry.role,
      flags: [...flags],
      ...(note ? { note } : {}),
    });
  }

  const overallCaution = highRisk ? "high" : moderateRisk ? "moderate" : "low";

  return {
    method: input.method ?? "rules",
    recognizedCount,
    items,
    overallCaution,
    warnings: [...warnings],
  };
}
