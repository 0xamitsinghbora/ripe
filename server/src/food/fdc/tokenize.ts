/**
 * Shared tokenizer for FDC food descriptions.
 *
 * Extracted from `rankCandidates` so three things stay in agreement: the search
 * index built offline, the query tokens used to hit it, and the scoring that
 * ranks what comes back. If the index were tokenized differently from the query,
 * retrieval would silently miss foods that scoring would have loved.
 */

/** Words that carry no discriminating power in FDC descriptions. */
export const STOP_WORDS = new Set([
  "and",
  "or",
  "with",
  "without",
  "in",
  "of",
  "from",
  "the",
  "a",
  "an",
  "all",
  "types",
  "type",
  "ns",
  "nfs",
  "includes",
  "varieties",
  "commercially",
  "prepared",
]);

/** Lowercases, strips punctuation, drops stop words and single characters. */
export function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, " ")
    .split(/\s+/)
    .filter((token) => token.length > 1 && !STOP_WORDS.has(token));
}

/**
 * Loose token equality, tolerating plurals and shared stems.
 *
 * Deliberately cheap — a prefix test rather than a stemmer. "tomato" matches
 * "tomatoes", "egg" matches "eggs", "roast" matches "roasted". The longer word
 * may only add an ending (up to three letters): an open prefix let "black"
 * match "blackberries" (so "black coffee" logged blackberries) and "butter"
 * match "buttermilk" (ISS-026).
 */
export const MAX_SUFFIX = 3;
export function tokenMatches(a: string, b: string): boolean {
  if (a === b) return true;
  const [short, long] = a.length <= b.length ? [a, b] : [b, a];
  return long.startsWith(short) && long.length - short.length <= MAX_SUFFIX;
}

/**
 * The leading comma-separated segment of an FDC description, which is where the
 * actual food name lives — "Broccoli, cooked, boiled, drained" describes
 * broccoli, while "Broccoli raab, cooked" describes a different vegetable.
 */
export function headTokens(name: string): string[] {
  return tokenize(name.split(",")[0]);
}
