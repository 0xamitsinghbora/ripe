import type { Nutrients } from "../domain";

type ProteinBreakdown = Nutrients["protein"];
type TrackedAmino = Exclude<keyof ProteinBreakdown, "total">;

/**
 * Grams of each tracked amino acid per gram of protein in a typical mixed
 * Indian diet (cereal + pulse + dairy). Used only when a food has no measured
 * amino acids: FDC Survey (FNDDS) and most Foundation rows, model estimates,
 * barcode products and hand-entered meals carry none.
 *
 * Leucine, isoleucine, valine and tryptophan are the original estimates. The
 * rest are medians over the ~750 INDB dishes with measured amino acids
 * (server/data/food/india-foods.json); lysine is rounded down from 0.055,
 * which meat dishes pull up, towards cereal-and-dal vegetarian meals.
 */
const AMINO_PER_PROTEIN_GRAM: Record<TrackedAmino, number> = {
  histidine: 0.024,
  isoleucine: 0.045,
  leucine: 0.078,
  lysine: 0.05,
  methionine: 0.019,
  cystine: 0.016,
  phenylalanine: 0.051,
  tyrosine: 0.036,
  threonine: 0.039,
  tryptophan: 0.012,
  valine: 0.052,
};

export const AMINO_KEYS = Object.keys(AMINO_PER_PROTEIN_GRAM) as TrackedAmino[];

const round4 = (value: number) => Math.round(value * 10000) / 10000;

/** Estimated grams of one amino acid for `protein` grams of protein. */
export function estimateAmino(key: TrackedAmino, protein: number): number {
  return protein > 0 ? round4(protein * AMINO_PER_PROTEIN_GRAM[key]) : 0;
}
