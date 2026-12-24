/**
 * JSON Schemas for model replies, passed to the Gemini API (`responseJsonSchema`)
 * so the reply's shape is enforced, not only asked for in the prompt. The callers
 * still read replies defensively: an error retry without schema, or an older
 * reply in a test, must not crash anything.
 *
 * Kept to the JSON Schema subset Gemini accepts: object / array / string /
 * number / boolean / enum, `required`, and `additionalProperties: false`.
 */

import { VOICE_WORKOUT_SET_TYPES } from "../../../shared/api";
import { SKIN_CONCERNS, WEIGHT_UNITS } from "../../../shared/domain";
import { HOUSEHOLD_UNITS, REFERENCE_KINDS, SCALE_UNITS } from "../food/meal/photoPortions";

/** A JSON Schema object, as sent to the provider. */
export type JsonSchema = Record<string, unknown>;

const STRING = { type: "string" };
const NUMBER = { type: "number" };
const STRINGS = arrayOf(STRING);
const enumOf = (values: readonly string[], description?: string): JsonSchema => ({
  type: "string",
  enum: [...values],
  ...(description ? { description } : {}),
});
function arrayOf(items: JsonSchema, description?: string): JsonSchema {
  return { type: "array", items, ...(description ? { description } : {}) };
}
/** A closed object: every property listed, `required` named explicitly. */
function object(properties: Record<string, JsonSchema>, required: readonly string[]): JsonSchema {
  return { type: "object", properties, required: [...required], additionalProperties: false };
}

const BOX = arrayOf(NUMBER, "[ymin, xmin, ymax, xmax], each 0-1000.");

/** How a food was cooked, as the photo model reports it; used to pick the table row. */
export const PREPARATIONS = ["raw", "boiled", "steamed", "fried", "roasted", "grilled", "baked", "cooked"] as const;

export const PHOTO_SCHEMA = object(
  {
    isFood: { type: "boolean", description: "False when the photo shows no food, drink, nutrition label, or food barcode." },
    kind: enumOf(
      ["food", "label", "barcode"],
      "Auto-detected subject: food/meal (including food on a scale), nutrition label, or product barcode."
    ),
    name: STRING,
    barcode: { type: "string", description: "Exact digits of a visible product barcode (EAN-13, EAN-8, UPC-A, UPC-E)." },
    scale: object(
      {
        value: NUMBER,
        unit: enumOf(SCALE_UNITS, "Weight or volume unit shown on the kitchen scale display."),
      },
      ["value", "unit"]
    ),
    label: object(
      {
        productName: STRING,
        basis: enumOf(["per_100g", "per_serving"]),
        servingGrams: NUMBER,
        count: NUMBER,
        energyKcal: NUMBER,
        proteinG: NUMBER,
        carbsG: NUMBER,
        fatG: NUMBER,
        sugarG: NUMBER,
        addedSugarG: NUMBER,
        fiberG: NUMBER,
        saturatedFatG: NUMBER,
        transFatG: NUMBER,
        cholesterolMg: NUMBER,
        sodiumMg: NUMBER,
      },
      ["basis"]
    ),
    items: arrayOf(
      object(
        {
          id: { type: "string", description: "The INDIAN FOOD LIST id, when the food is on the list." },
          name: STRING,
          grams: NUMBER,
          pieces: NUMBER,
          preparation: enumOf(PREPARATIONS),
          confidence: { type: "number", description: "How sure the model is of this food and its amount, 0-1." },
          container: { type: "string", description: "One of the user's own containers the food is served in, by name." },
          fill: { type: "number", description: "How full that container is, 0.1-1.2." },
          unit: enumOf(HOUSEHOLD_UNITS, "Household unit the amount is in, for foods that aren't counted."),
          amount: { type: "number", description: "How many of `unit`, e.g. 0.75 katori." },
          box: BOX,
        },
        ["name"]
      )
    ),
    references: arrayOf(
      object({ kind: enumOf(REFERENCE_KINDS), box: BOX }, ["kind", "box"]),
      "Plates, thalis, katoris and bowls in the photo, as size references."
    ),
    alternatives: STRINGS,
    confidence: NUMBER,
  },
  ["isFood", "name", "items", "alternatives", "confidence"]
);

const CORRECTION_OPS = ["add", "remove", "scale", "replace"] as const;

/** Edit operations on a meal's item list; the server applies and checks them. */
export const CORRECTION_SCHEMA = object(
  {
    ops: arrayOf(
      object(
        {
          op: enumOf(CORRECTION_OPS),
          /** Index into the current item list (remove, scale, replace). */
          item: NUMBER,
          /** The new food (add, replace). */
          name: STRING,
          grams: NUMBER,
          /** Multiplier (scale). */
          factor: NUMBER,
        },
        ["op"]
      )
    ),
  },
  ["ops"]
);

const BATCH_PREP_NOTES = object(
  { storeSeparately: STRINGS, fridgeLifeDays: NUMBER, reheatMethod: STRING },
  ["storeSeparately", "fridgeLifeDays", "reheatMethod"]
);

/** A recipe's fields besides its ingredients, which differ by how the amount is given. */
function recipe(
  ingredientAmount: Record<string, JsonSchema>,
  ingredientRequired: readonly string[],
  extra: Record<string, JsonSchema> = {},
  extraRequired: readonly string[] = []
): JsonSchema {
  return object(
    {
      ...extra,
      prepMinutes: NUMBER,
      cookMinutes: NUMBER,
      ingredients: arrayOf(
        object(
          {
            name: STRING,
            quantity: { type: ["number", "null"] },
            unit: STRING,
            ...ingredientAmount,
            allergens: STRINGS,
            scalingType: STRING,
            householdUnit: STRING,
          },
          ["name", "quantity", "unit", ...ingredientRequired, "allergens"]
        )
      ),
      steps: STRINGS,
      tips: STRINGS,
      batchPrepNotes: BATCH_PREP_NOTES,
    },
    [...extraRequired, "prepMinutes", "cookMinutes", "ingredients", "steps", "tips"]
  );
}

/** A plan meal's recipe: each ingredient points at one of the meal's foods by index. */
export const RECIPE_SCHEMA = recipe({ food: NUMBER }, ["food"]);

/**
 * What a craving's or an import's ingredient weighs, and the model's estimate
 * of its nutrition at that weight, used when no food table knows it.
 */
const ESTIMATED_INGREDIENT = { gramsEstimate: NUMBER, kcal: NUMBER, protein: NUMBER, carbs: NUMBER, fat: NUMBER };

/** A recipe from a craving or an import: ingredients carry their own gram estimate. */
export const CRAVING_OR_IMPORT_RECIPE_SCHEMA = recipe(ESTIMATED_INGREDIENT, ["gramsEstimate"], { name: STRING }, ["name"]);

/** A craving recipe, plus the calories of the dish as usually served, for "have the real thing". */
export const CRAVING_RECIPE_SCHEMA = recipe(
  ESTIMATED_INGREDIENT,
  ["gramsEstimate"],
  { name: STRING, usualCalories: NUMBER, usualServing: STRING },
  ["name"]
);

export const BATCH_PREP_SCHEMA = object(
  {
    totalMinutes: NUMBER,
    summary: STRING,
    steps: arrayOf(
      object(
        { windowLabel: STRING, startMinute: NUMBER, endMinute: NUMBER, title: STRING, detail: STRING, station: STRING },
        ["windowLabel", "startMinute", "endMinute", "title", "detail"]
      )
    ),
    storageTips: STRINGS,
  },
  ["totalMinutes", "summary", "steps", "storageTips"]
);

export const CHECK_IN_NARRATIVE_SCHEMA = object({ narrative: STRING }, ["narrative"]);

export const PRODUCT_SWAPS_SCHEMA = object(
  { swaps: arrayOf(object({ name: STRING, why: STRING }, ["name", "why"])) },
  ["swaps"]
);

export const PLAN_CONSTRAINTS_SCHEMA = object(
  { avoidFoods: STRINGS, meatFreeWeekdays: arrayOf(NUMBER), kitchenAppliances: STRINGS, summary: STRING },
  ["avoidFoods", "summary"]
);

const NAMED_GRAMS = object({ name: STRING, grams: NUMBER }, ["name", "grams"]);

export const TEXT_DECOMPOSE_SCHEMA = object(
  { isFood: { type: "boolean" }, mealName: STRING, items: arrayOf(NAMED_GRAMS) },
  ["isFood", "items"]
);

export const SEASONAL_DROPS_SCHEMA = object(
  {
    recipes: arrayOf(
      object({ name: STRING, mealTimes: STRINGS, costTier: STRING, ingredients: arrayOf(NAMED_GRAMS) }, [
        "name",
        "mealTimes",
        "ingredients",
      ])
    ),
  },
  ["recipes"]
);

const NULLABLE_NUMBER = { type: ["number", "null"] };
const NULLABLE_STRING = { type: ["string", "null"] };

export const VOICE_WORKOUT_SCHEMA = object(
  {
    workout_date: STRING,
    workout_title: STRING,
    overall_notes: NULLABLE_STRING,
    exercises: arrayOf(
      object(
        {
          raw_name: STRING,
          normalized_name: STRING,
          sets: arrayOf(
            object(
              {
                set_number: NUMBER,
                set_type: enumOf(VOICE_WORKOUT_SET_TYPES),
                weight: NUMBER,
                unit: enumOf(WEIGHT_UNITS),
                reps: NUMBER,
                rpe: NULLABLE_NUMBER,
                notes: NULLABLE_STRING,
              },
              ["set_number", "set_type", "weight", "unit", "reps", "rpe", "notes"]
            )
          ),
        },
        ["raw_name", "normalized_name", "sets"]
      )
    ),
    ambiguities: STRINGS,
  },
  ["workout_date", "overall_notes", "exercises", "ambiguities"]
);

export const MENU_SCAN_SCHEMA = object(
  {
    picks: arrayOf(
      object(
        {
          name: STRING,
          portion: STRING,
          kcalMin: NUMBER,
          kcalMax: NUMBER,
          proteinG: NUMBER,
          reason: STRING,
          box: arrayOf(NUMBER, "[ymin, xmin, ymax, xmax], each 0-1000."),
        },
        ["name", "portion", "kcalMin", "kcalMax", "reason"]
      )
    ),
    note: STRING,
  },
  ["picks"]
);

export const COACH_ANSWER_SCHEMA = object(
  {
    answer: STRING,
    followUps: arrayOf(STRING, "Up to 3 short next questions, in the user's voice."),
  },
  ["answer"]
);

const SKIN_BAND_ENUM = enumOf(["none", "mild", "moderate", "noticeable"]);

export const SKIN_PHOTO_SCHEMA = object(
  {
    photoQuality: enumOf(["ok", "dark", "blurry", "no_face", "occluded"]),
    qualityHint: STRING,
    observations: object(
      {
        oiliness: SKIN_BAND_ENUM,
        dryness: SKIN_BAND_ENUM,
        visibleBreakouts: SKIN_BAND_ENUM,
        redness: SKIN_BAND_ENUM,
        unevenTone: SKIN_BAND_ENUM,
      },
      ["oiliness", "dryness", "visibleBreakouts", "redness", "unevenTone"],
    ),
    suggestedConcerns: arrayOf(enumOf(SKIN_CONCERNS)),
    confidence: {
      type: "number",
      description: "How sure the model is of the photo quality and visible observations, 0-1.",
    },
    summary: STRING,
    redFlags: STRINGS,
  },
  ["photoQuality", "summary", "redFlags"],
);

export const SKIN_OCR_SCHEMA = object(
  {
    ingredients: arrayOf(STRING, "INCI ingredient names read verbatim from the label."),
  },
  ["ingredients"],
);
