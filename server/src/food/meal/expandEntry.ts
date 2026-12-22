import { clamp } from "../../../../shared/math";
import type { CatalogEntry } from "../catalog/foodCatalog";
import { DEFAULT_PORTION_GRAMS, itemToGrams } from "./portionPriors";
import type { DetectedItem } from "./parseDescription";

/**
 * Turns a recognized catalog entry into the items to look up.
 *
 * Single ingredients pass through unchanged — a raw chicken breast is one USDA
 * row and one weight, which is the accurate path and the one users are steered
 * toward.
 *
 * Composed dishes are decomposed into their raw ingredients instead. A finished
 * omelette or curry has no trustworthy single FDC row, and picking one attributes
 * a whole dish's calories from a guess. Its ingredients do have reliable rows, so
 * the estimate is assembled from those and scaled to the observed portion.
 */

const MIN_GRAMS = 1;
const MAX_GRAMS = 1500;

/** Default weight for an entry when no scale reading is available. */
export function entryGrams(entry: CatalogEntry): number {
  return entry.grams ?? itemToGrams(entry.label) ?? DEFAULT_PORTION_GRAMS;
}

function clampGrams(grams: number): number {
  return clamp(Math.round(grams), MIN_GRAMS, MAX_GRAMS);
}

/**
 * Expands an entry into detected items.
 *
 * @param entry The recognized catalog entry.
 * @param grams Total weight of the portion. Defaults to the entry's prior.
 * @returns One item for an ingredient, or one per component for a dish, each
 *   scaled so the components stay in proportion to the actual portion.
 */
export default function expandEntry(
  entry: CatalogEntry,
  grams?: number
): DetectedItem[] {
  const totalGrams = grams ?? entryGrams(entry);
  const components = entry.components;

  if (!components || components.length === 0) {
    return [{ name: entry.query ?? entry.label, grams: clampGrams(totalGrams) }];
  }

  // Scale the recipe to the portion actually observed. Component grams are raw
  // weights for one reference serving, so the ratio is against that reference,
  // not against the sum of components (cooking changes total mass).
  const reference = entry.grams ?? totalGrams;
  const scale = reference > 0 ? totalGrams / reference : 1;

  return components.map((component) => ({
    name: component.query,
    grams: clampGrams(component.grams * scale),
  }));
}
