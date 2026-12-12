/**
 * JSON Schemas for model replies, passed to the Gemini API (`responseJsonSchema`)
 * so the reply's shape is enforced, not only asked for in the prompt. The callers
 * still read replies defensively: an error retry without schema, or an older
 * reply in a test, must not crash anything.
 *
 * Kept to the JSON Schema subset Gemini accepts: object / array / string /
 * number / boolean / enum, `required`, and `additionalProperties: false`.
 */

import { HOUSEHOLD_UNITS, REFERENCE_KINDS } from "../food/meal/photoPortions";

/** A JSON Schema object, as sent to the provider. */
export type JsonSchema = Record<string, unknown>;

/** How a food was cooked, as the photo model reports it; used to pick the table row. */
export const PREPARATIONS = ["raw", "boiled", "steamed", "fried", "roasted", "grilled", "baked", "cooked"] as const;
export type Preparation = (typeof PREPARATIONS)[number];

export const PHOTO_SCHEMA: JsonSchema = {
  type: "object",
  properties: {
    isFood: { type: "boolean", description: "False when the photo shows no food or drink." },
    name: { type: "string" },
    items: {
      type: "array",
      items: {
        type: "object",
        properties: {
          id: { type: "string", description: "The INDIAN FOOD LIST id, when the food is on the list." },
          name: { type: "string" },
          grams: { type: "number" },
          pieces: { type: "number" },
          preparation: { type: "string", enum: [...PREPARATIONS] },
          confidence: { type: "number", description: "How sure the model is of this food and its amount, 0-1." },
          container: { type: "string", description: "One of the user's own containers the food is served in, by name." },
          fill: { type: "number", description: "How full that container is, 0.1-1.2." },
          unit: { type: "string", enum: [...HOUSEHOLD_UNITS], description: "Household unit the amount is in, for foods that aren't counted." },
          amount: { type: "number", description: "How many of `unit`, e.g. 0.75 katori." },
          box: { type: "array", items: { type: "number" }, description: "[ymin, xmin, ymax, xmax], each 0-1000." },
        },
        required: ["name"],
        additionalProperties: false,
      },
    },
    references: {
      type: "array",
      description: "Plates, thalis, katoris and bowls in the photo, as size references.",
      items: {
        type: "object",
        properties: {
          kind: { type: "string", enum: [...REFERENCE_KINDS] },
          box: { type: "array", items: { type: "number" }, description: "[ymin, xmin, ymax, xmax], each 0-1000." },
        },
        required: ["kind", "box"],
        additionalProperties: false,
      },
    },
    alternatives: { type: "array", items: { type: "string" } },
    confidence: { type: "number" },
  },
  required: ["isFood", "name", "items", "alternatives", "confidence"],
  additionalProperties: false,
};

export const CORRECTION_OPS = ["add", "remove", "scale", "replace"] as const;
export type CorrectionOpKind = (typeof CORRECTION_OPS)[number];

/** Edit operations on a meal's item list; the server applies and checks them. */
export const CORRECTION_SCHEMA: JsonSchema = {
  type: "object",
  properties: {
    ops: {
      type: "array",
      items: {
        type: "object",
        properties: {
          op: { type: "string", enum: [...CORRECTION_OPS] },
          /** Index into the current item list (remove, scale, replace). */
          item: { type: "number" },
          /** The new food (add, replace). */
          name: { type: "string" },
          grams: { type: "number" },
          /** Multiplier (scale). */
          factor: { type: "number" },
        },
        required: ["op"],
        additionalProperties: false,
      },
    },
  },
  required: ["ops"],
  additionalProperties: false,
};

export const RECIPE_SCHEMA: JsonSchema = {
  type: "object",
  properties: {
    prepMinutes: { type: "number" },
    cookMinutes: { type: "number" },
    ingredients: {
      type: "array",
      items: {
        type: "object",
        properties: {
          name: { type: "string" },
          quantity: { type: ["number", "null"] },
          unit: { type: "string" },
          food: { type: "number" },
          allergens: { type: "array", items: { type: "string" } },
          scalingType: { type: "string" },
          householdUnit: { type: "string" },
        },
        required: ["name", "quantity", "unit", "food", "allergens"],
        additionalProperties: false,
      },
    },
    steps: { type: "array", items: { type: "string" } },
    tips: { type: "array", items: { type: "string" } },
    batchPrepNotes: {
      type: "object",
      properties: {
        storeSeparately: { type: "array", items: { type: "string" } },
        fridgeLifeDays: { type: "number" },
        reheatMethod: { type: "string" },
      },
      required: ["storeSeparately", "fridgeLifeDays", "reheatMethod"],
      additionalProperties: false,
    },
  },
  required: ["prepMinutes", "cookMinutes", "ingredients", "steps", "tips"],
  additionalProperties: false,
};

export const CRAVING_OR_IMPORT_RECIPE_SCHEMA: JsonSchema = {
  type: "object",
  properties: {
    name: { type: "string" },
    prepMinutes: { type: "number" },
    cookMinutes: { type: "number" },
    ingredients: {
      type: "array",
      items: {
        type: "object",
        properties: {
          name: { type: "string" },
          quantity: { type: ["number", "null"] },
          unit: { type: "string" },
          gramsEstimate: { type: "number" },
          scalingType: { type: "string" },
          householdUnit: { type: "string" },
          allergens: { type: "array", items: { type: "string" } },
        },
        required: ["name", "quantity", "unit", "gramsEstimate", "allergens"],
        additionalProperties: false,
      },
    },
    steps: { type: "array", items: { type: "string" } },
    tips: { type: "array", items: { type: "string" } },
    batchPrepNotes: {
      type: "object",
      properties: {
        storeSeparately: { type: "array", items: { type: "string" } },
        fridgeLifeDays: { type: "number" },
        reheatMethod: { type: "string" },
      },
      required: ["storeSeparately", "fridgeLifeDays", "reheatMethod"],
      additionalProperties: false,
    },
  },
  required: ["name", "prepMinutes", "cookMinutes", "ingredients", "steps", "tips"],
  additionalProperties: false,
};

export const BATCH_PREP_SCHEMA: JsonSchema = {
  type: "object",
  properties: {
    totalMinutes: { type: "number" },
    summary: { type: "string" },
    steps: {
      type: "array",
      items: {
        type: "object",
        properties: {
          windowLabel: { type: "string" },
          startMinute: { type: "number" },
          endMinute: { type: "number" },
          title: { type: "string" },
          detail: { type: "string" },
          station: { type: "string" },
        },
        required: ["windowLabel", "startMinute", "endMinute", "title", "detail"],
        additionalProperties: false,
      },
    },
    storageTips: { type: "array", items: { type: "string" } },
  },
  required: ["totalMinutes", "summary", "steps", "storageTips"],
  additionalProperties: false,
};

export const CHECK_IN_NARRATIVE_SCHEMA: JsonSchema = {
  type: "object",
  properties: {
    narrative: { type: "string" },
  },
  required: ["narrative"],
  additionalProperties: false,
};

export const PLAN_CONSTRAINTS_SCHEMA: JsonSchema = {
  type: "object",
  properties: {
    avoidFoods: { type: "array", items: { type: "string" } },
    meatFreeWeekdays: { type: "array", items: { type: "number" } },
    kitchenAppliances: { type: "array", items: { type: "string" } },
    summary: { type: "string" },
  },
  required: ["avoidFoods", "summary"],
  additionalProperties: false,
};

export const TEXT_DECOMPOSE_SCHEMA: JsonSchema = {
  type: "object",
  properties: {
    mealName: { type: "string" },
    items: {
      type: "array",
      items: {
        type: "object",
        properties: {
          name: { type: "string" },
          grams: { type: "number" },
        },
        required: ["name", "grams"],
        additionalProperties: false,
      },
    },
  },
  required: ["items"],
  additionalProperties: false,
};

export const SEASONAL_DROPS_SCHEMA: JsonSchema = {
  type: "object",
  properties: {
    recipes: {
      type: "array",
      items: {
        type: "object",
        properties: {
          name: { type: "string" },
          mealTimes: { type: "array", items: { type: "string" } },
          costTier: { type: "string" },
          ingredients: {
            type: "array",
            items: {
              type: "object",
              properties: {
                name: { type: "string" },
                grams: { type: "number" },
              },
              required: ["name", "grams"],
              additionalProperties: false,
            },
          },
        },
        required: ["name", "mealTimes", "ingredients"],
        additionalProperties: false,
      },
    },
  },
  required: ["recipes"],
  additionalProperties: false,
};

export const WORKOUT_CONSTRAINTS_SCHEMA: JsonSchema = {
  type: "object",
  properties: {
    injuries: { type: "array", items: { type: "string" } },
    sessionMinutes: { type: "number" },
    swapExercise: { type: "string" },
    formCues: { type: "array", items: { type: "string" } },
    summary: { type: "string" },
  },
  required: ["injuries", "formCues", "summary"],
  additionalProperties: false,
};

export const VOICE_WORKOUT_SCHEMA: JsonSchema = {
  type: "object",
  properties: {
    workout_date: { type: "string" },
    workout_title: { type: "string" },
    overall_notes: { type: ["string", "null"] },
    exercises: {
      type: "array",
      items: {
        type: "object",
        properties: {
          raw_name: { type: "string" },
          normalized_name: { type: "string" },
          sets: {
            type: "array",
            items: {
              type: "object",
              properties: {
                set_number: { type: "number" },
                set_type: { type: "string", enum: ["warmup", "working", "dropset", "failure"] },
                weight: { type: "number" },
                unit: { type: "string", enum: ["kg", "lbs"] },
                reps: { type: "number" },
                rpe: { type: ["number", "null"] },
                notes: { type: ["string", "null"] },
              },
              required: ["set_number", "set_type", "weight", "unit", "reps", "rpe", "notes"],
              additionalProperties: false,
            },
          },
        },
        required: ["raw_name", "normalized_name", "sets"],
        additionalProperties: false,
      },
    },
    ambiguities: { type: "array", items: { type: "string" } },
  },
  required: ["workout_date", "overall_notes", "exercises", "ambiguities"],
  additionalProperties: false,
};
