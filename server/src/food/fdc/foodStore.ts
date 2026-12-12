/**
 * Query engine over the bundled FDC database.
 *
 * Deliberately free of React Native and Node specifics: it takes an already
 * decoded nutrient block plus text index and answers lookups. That keeps it
 * usable from the app (via `lib/fdc/database.ts`, which reads the assets) and
 * from the build-time verification scripts (which read the same files off disk),
 * so what gets verified is exactly what ships.
 *
 * `getFood` is a primary-key lookup into the bundled binary, so there is no
 * retry, rate-limit spacing, or 404-fallback machinery.
 */

import type { Food } from "../../../../shared/domain";
import type { Candidate } from "../meal/rankCandidates";
import {
  dataTypeFromCode,
  readNutrientRow,
  type FdcNutrientBlock,
} from "./binary";
import type { FdcTextIndex } from "./indexFormat";
import { deriveMacros } from "./nutrientSpec";
import { MAX_SUFFIX, tokenize, tokenMatches } from "./tokenize";
import { expandTokensWithSynonyms } from "./synonyms";

/**
 * `dataType` strings as the FDC API spelled them.
 *
 * `rankCandidates.DATA_TYPE_WEIGHT` is keyed on these, so candidates must keep
 * using them even though `FoodIdentity` uses the shorter internal names.
 */
const API_DATA_TYPE_BY_CODE = ["Foundation", "SR Legacy", "Survey (FNDDS)"];

/**
 * How many rows retrieval hands to `rankCandidates`.
 *
 * The old API path fetched 8 candidates per item because each one cost a network
 * round trip. Local retrieval is a map lookup, so the budget is set by how many
 * descriptions are cheap to score rather than by latency — and a wider net means
 * the right row is far less likely to be missed before scoring ever sees it.
 */
const RETRIEVAL_LIMIT = 200;

export type FoodStore = {
  foodCount: number;
  /** Ranking candidates for a query, unfiltered and unscored. */
  searchCandidates: (query: string, limit?: number) => Candidate[];
  /** Full food record by FDC id, or null when the id is not in the bundle. */
  getFood: (fdcId: number) => Food | null;
  /** Every description, in row order. Used by the build-time pinning script. */
  names: readonly string[];
};

/**
 * Builds the store's lookup structures.
 *
 * Both are derived rather than stored: an 8k-entry map and a 3k-entry sorted
 * array cost a millisecond to build and would cost more asset bytes to ship.
 */
function prepare(block: FdcNutrientBlock, index: FdcTextIndex) {
  const rowByFdcId = new Map<number, number>();
  for (let row = 0; row < block.foodCount; row += 1) {
    rowByFdcId.set(block.fdcIds[row], row);
  }

  // Sorted so prefix matches can be found by binary search, which is what makes
  // retrieval agree with `tokenMatches` in the scorer.
  const sortedTokens = Object.keys(index.tokens).sort();

  return { rowByFdcId, sortedTokens };
}

/** First position in `sorted` at which `value` could be inserted. */
function lowerBound(sorted: string[], value: string): number {
  let low = 0;
  let high = sorted.length;
  while (low < high) {
    const middle = (low + high) >>> 1;
    if (sorted[middle] < value) low = middle + 1;
    else high = middle;
  }
  return low;
}

/**
 * Index tokens that `tokenMatches` would consider equal to `queryToken`.
 *
 * `tokenMatches` accepts a match in either direction, so this collects both:
 * indexed tokens extending the query ("tomato" finding "tomatoes"), found as a
 * contiguous run in the sorted token list, and indexed tokens the query extends
 * ("tomatoes" finding "tomato"), found by testing each prefix directly.
 */
function matchingTokens(
  sortedTokens: string[],
  tokens: Record<string, number[]>,
  queryToken: string
): number[][] {
  const postings: number[][] = [];

  for (let start = lowerBound(sortedTokens, queryToken); start < sortedTokens.length; start += 1) {
    const token = sortedTokens[start];
    if (!token.startsWith(queryToken)) break;
    if (tokenMatches(token, queryToken)) postings.push(tokens[token]);
  }

  for (let length = Math.max(2, queryToken.length - MAX_SUFFIX); length < queryToken.length; length += 1) {
    const prefix = queryToken.slice(0, length);
    const posting = tokens[prefix] as number[] | undefined; // absent for unseen prefixes
    if (posting) postings.push(posting);
  }

  return postings;
}

/**
 * Creates a store over a decoded database.
 *
 * @param block Numeric nutrient block.
 * @param index Text and search index, row-aligned with `block`.
 */
export default function createFoodStore(
  block: FdcNutrientBlock,
  index: FdcTextIndex
): FoodStore {
  const { rowByFdcId, sortedTokens } = prepare(block, index);

  function categoryOf(row: number): string | null {
    const position = index.categoryIds[row];
    if (position < 0) return null;
    return index.categories[position] ?? null;
  }

  function foodAtRow(row: number): Food {
    const nutrients = readNutrientRow(block, row);
    const category = categoryOf(row);

    return {
      identity: {
        source: "fdc",
        id: block.fdcIds[row],
        dataType: dataTypeFromCode(block.dataTypes[row]),
      },
      name: { en: index.names[row] },
      category: category ? { en: category } : undefined,
      macroNutrients: deriveMacros(nutrients),
      nutrients,
    };
  }

  function candidateAtRow(row: number): Candidate {
    const nutrients = readNutrientRow(block, row);
    return {
      fdcId: block.fdcIds[row],
      name: index.names[row],
      category: categoryOf(row),
      dataType: API_DATA_TYPE_BY_CODE[block.dataTypes[row]] ?? "Foundation",
      macros: deriveMacros(nutrients),
    };
  }

  return {
    foodCount: block.foodCount,
    names: index.names,

    searchCandidates(query, limit = RETRIEVAL_LIMIT) {
      const baseTokens = tokenize(query);
      if (baseTokens.length === 0) return [];
      const queryTokens = expandTokensWithSynonyms(baseTokens);

      // Rows scored by how many distinct query tokens they contain. A row that
      // matches "chicken" and "breast" must outrank one matching only "chicken",
      // regardless of how the scorer later weighs them.
      const hits = new Map<number, number>();
      for (const queryToken of queryTokens) {
        const seen = new Set<number>();
        for (const posting of matchingTokens(sortedTokens, index.tokens, queryToken)) {
          for (const row of posting) {
            if (seen.has(row)) continue;
            seen.add(row);
            hits.set(row, (hits.get(row) ?? 0) + 1);
          }
        }
      }

      if (hits.size === 0) return [];

      const rows = [...hits.entries()].sort((a, b) => b[1] - a[1]);
      return rows
        .slice(0, limit)
        .map(([row]) => candidateAtRow(row));
    },

    getFood(fdcId) {
      const row = rowByFdcId.get(fdcId);
      return row === undefined ? null : foodAtRow(row);
    },
  };
}
