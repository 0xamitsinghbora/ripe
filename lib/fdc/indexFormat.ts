/**
 * Text and search index for the bundled FDC database.
 *
 * Shipped as JSON alongside the numeric block. Descriptions and categories are
 * strings, and strings compress and decode better as JSON than as anything we
 * would hand-roll — `File.text()` plus `JSON.parse` is a single native decode.
 *
 * Every array is aligned by row index with the numeric block, so row `n` in
 * `names` describes the same food as row `n` in the nutrient matrix.
 */

/** Bump when the index shape changes. Load rejects a mismatch. */
export const FDC_INDEX_FORMAT_VERSION = 1;

export type FdcTextIndex = {
  formatVersion: number;
  /** ISO timestamp of the build, for support and debugging. */
  builtAt: string;
  /** FDC release used per data type, e.g. `{ "SR Legacy": "2018-04" }`. */
  releases: Record<string, string>;
  foodCount: number;
  /**
   * Stored nutrient column order, mirrored from `NUTRIENT_COLUMNS`.
   *
   * Redundant with the binary header's column count, but a name list catches the
   * case where columns were reordered without the count changing.
   */
  nutrientColumns: string[];
  /** FDC description per row. */
  names: string[];
  /** Deduplicated category names, referenced by `categoryIds`. */
  categories: string[];
  /** Index into `categories` per row; -1 when the source had no category. */
  categoryIds: number[];
  /**
   * Inverted index: token to the rows whose description contains it.
   *
   * Built with `lib/fdc/tokenize`, the same tokenizer the query side and
   * `rankCandidates` use.
   */
  tokens: Record<string, number[]>;
};

/** Cheap structural check on a parsed index. */
export function assertValidTextIndex(
  index: FdcTextIndex,
  expectedNutrientColumns: readonly string[]
): void {
  if (index.formatVersion !== FDC_INDEX_FORMAT_VERSION) {
    throw new Error(
      `FDC index asset is format v${String(index.formatVersion)}, expected v${String(
        FDC_INDEX_FORMAT_VERSION
      )}. Rebuild it with "npm run food-db:build".`
    );
  }

  if (index.names.length !== index.foodCount) {
    throw new Error("FDC index asset has a name count mismatch");
  }

  if (index.categoryIds.length !== index.foodCount) {
    throw new Error("FDC index asset has a category count mismatch");
  }

  const columnsMatch =
    index.nutrientColumns.length === expectedNutrientColumns.length &&
    index.nutrientColumns.every(
      (column, position) => column === expectedNutrientColumns[position]
    );
  if (!columnsMatch) {
    throw new Error(
      'FDC index asset was built with different nutrient columns. Rebuild it with "npm run food-db:build".'
    );
  }
}
