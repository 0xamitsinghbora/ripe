import parseDescription, { type DetectedItem } from "./parseDescription";

/**
 * Applies a free-text correction to an already-detected item list.
 *
 * Replaces the LLM correction step with a small set of explicit intents. The
 * tradeoff is deliberate: the LLM handled arbitrary phrasing but could silently
 * rewrite items the user never mentioned. These rules only ever touch items the
 * user named, and anything unrecognized is treated as an addition rather than a
 * wholesale replacement.
 *
 * Recognized forms:
 * - "remove the rice" / "no cheese" / "without oil"
 * - "add a slice of bread" / "also 200g chicken"
 * - "replace chicken with tofu" / "that's not chicken, it's tofu"
 * - "half the rice" / "double the pasta"
 * - anything else — parsed as items and merged in
 */

const MAX_GRAMS = 1500;

const REMOVE_PATTERN = /^(?:remove|delete|drop|no|without|minus)\s+(.+)$/;
const ADD_PATTERN = /^(?:add|plus|include|also|and)\s+(.+)$/;
const REPLACE_PATTERN = /^(?:replace|swap|change)\s+(.+?)\s+(?:with|for|to)\s+(.+)$/;
const NOT_PATTERN =
  /(?:that'?s not|it'?s not|not|isn'?t|wasn'?t)\s+(.+?)[,.]?\s+(?:it'?s|it was|but|its)\s+(.+)$/;
const HALVE_PATTERN = /^(?:half|halve)\s+(?:of\s+)?(?:the\s+)?(.+)$/;
const DOUBLE_PATTERN = /^(?:double|twice)\s+(?:the\s+)?(.+)$/;

function normalize(text: string): string {
  return text.toLowerCase().replace(/\s+/g, " ").trim();
}

/** Meaningful tokens of a phrase, for loose item matching. */
function tokens(text: string): string[] {
  return normalize(text)
    .replace(/[^a-z0-9 ]/g, " ")
    .split(/\s+/)
    .filter((token) => token.length > 2);
}

/** True when `item` plausibly refers to `phrase`. */
function matches(item: DetectedItem, phrase: string): boolean {
  const phraseTokens = tokens(phrase);
  if (phraseTokens.length === 0) return false;
  const itemTokens = tokens(item.name);
  return phraseTokens.some((token) =>
    itemTokens.some(
      (itemToken) => itemToken.includes(token) || token.includes(itemToken)
    )
  );
}

function mergeItems(
  existing: DetectedItem[],
  additions: DetectedItem[]
): DetectedItem[] {
  const result = [...existing];
  for (const addition of additions) {
    const index = result.findIndex((item) => item.name === addition.name);
    if (index === -1) {
      result.push(addition);
      continue;
    }
    result[index] = {
      ...result[index],
      grams: Math.min(MAX_GRAMS, result[index].grams + addition.grams),
    };
  }
  return result;
}

function scaleMatching(
  items: DetectedItem[],
  phrase: string,
  factor: number
): DetectedItem[] {
  return items.map((item) =>
    matches(item, phrase)
      ? {
          ...item,
          grams: Math.max(1, Math.min(MAX_GRAMS, Math.round(item.grams * factor))),
        }
      : item
  );
}

/**
 * Applies a correction to a detected item list.
 *
 * @param previousItems Items currently on the meal.
 * @param correction The user's free-text correction.
 * @returns The updated item list. Unchanged when the correction is empty.
 */
export default function applyCorrection(
  previousItems: DetectedItem[],
  correction: string
): DetectedItem[] {
  const text = normalize(correction);
  if (text.length === 0) return previousItems;

  const replace = REPLACE_PATTERN.exec(text) ?? NOT_PATTERN.exec(text);
  if (replace) {
    const [, oldPhrase, newPhrase] = replace;
    const removed = previousItems.filter((item) => matches(item, oldPhrase));
    const kept = previousItems.filter((item) => !matches(item, oldPhrase));
    const parsed = parseDescription(newPhrase).items;
    if (parsed.length === 0) return previousItems;

    // Carry the replaced item's weight over: "that's not chicken, it's tofu"
    // means the same portion, just a different food.
    const replacements =
      removed.length > 0 && parsed.length === 1
        ? [{ ...parsed[0], grams: removed[0].grams }]
        : parsed;

    return mergeItems(kept, replacements);
  }

  const halve = HALVE_PATTERN.exec(text);
  if (halve) return scaleMatching(previousItems, halve[1], 0.5);

  const double = DOUBLE_PATTERN.exec(text);
  if (double) return scaleMatching(previousItems, double[1], 2);

  const remove = REMOVE_PATTERN.exec(text);
  if (remove) {
    const kept = previousItems.filter((item) => !matches(item, remove[1]));
    // Refuse to empty the meal on an ambiguous phrase.
    return kept.length > 0 ? kept : previousItems;
  }

  const add = ADD_PATTERN.exec(text);
  const additions = parseDescription(add ? add[1] : text).items;
  if (additions.length === 0) return previousItems;

  return mergeItems(previousItems, additions);
}
