import type { Nutrients } from "../domain";

type ProteinBreakdown = Nutrients["protein"];
type TrackedAmino = Exclude<keyof ProteinBreakdown, "total">;

/**
 * Grams of each tracked amino acid per gram of protein in a typical mixed
 * Indian diet (cereal + pulse + dairy). Used only when a food has no measured
 * amino acids: FDC Survey (FNDDS) and most Foundation rows, model estimates,
 * barcode products and hand-entered meals carry none.
 */
export const AMINO_PER_PROTEIN_GRAM: Record<TrackedAmino, number> = {
  leucine: 0.078,
  isoleucine: 0.045,
  valine: 0.052,
  tryptophan: 0.012,
};

const AMINO_KEYS = Object.keys(AMINO_PER_PROTEIN_GRAM) as TrackedAmino[];

const round4 = (value: number) => Math.round(value * 10000) / 10000;

/** Estimated grams of one amino acid for `protein` grams of protein. */
export function estimateAmino(key: TrackedAmino, protein: number): number {
  return protein > 0 ? round4(protein * AMINO_PER_PROTEIN_GRAM[key]) : 0;
}

/**
 * Fills the amino acids from protein when none were measured (all zero with
 * protein present). Measured values, even partial ones, are kept as they are.
 */
export function fillMissingAminoAcids(protein: ProteinBreakdown): ProteinBreakdown {
  if (!(protein.total > 0) || AMINO_KEYS.some((k) => protein[k] > 0)) return protein;
  const out = { ...protein };
  for (const k of AMINO_KEYS) out[k] = estimateAmino(k, protein.total);
  return out;
}
