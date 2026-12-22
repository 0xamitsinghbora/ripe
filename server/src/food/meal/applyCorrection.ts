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
 * - "dal is 200 g" / "make the rice 2 katori"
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
/** An amount: a number, or a word one ("half", "a", "two"). */
const AMOUNT = String.raw`(?:\d|half\b|an?\b|one\b|two\b|three\b|four\b|five\b)`;
const LEADING_HEDGE = /^(?:actually|only|just|about|around|really|it(?:'s|\s+was|\s+is))\s+/;
/** "dal is 200 g" / "the rice was 2 katori" / "make the dal 1 bowl" / "dal should be 150g". */
const SET_PATTERN = new RegExp(
  String.raw`^(?:make\s+(?:the\s+|my\s+)?(.+?)|(?:the\s+|my\s+)?(.+?)\s+(?:is|was|were|are|=|should be))\s+(?:actually\s+|about\s+|around\s+|only\s+|just\s+)?(${AMOUNT}.*)$`
);

function stripHedges(text: string): string {
  let out = text.trim();
  while (LEADING_HEDGE.test(out)) out = out.replace(LEADING_HEDGE, "").trim();
  return out;
}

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
 * "dal is 200 g": sets the named items' amount in place. Null unless the text
 * names an item on the meal and gives a real amount (a number, weight or
 * measure), so "rice is brown rice" is left to the other rules.
 */
function setAmount(items: DetectedItem[], text: string): DetectedItem[] | null {
  const set = SET_PATTERN.exec(text);
  if (!set) return null;
  // One of the two alternatives' groups matched; the other is undefined.
  const phrase = (set[1] as string | undefined) ?? set[2];
  const amount = set[3];
  if (!items.some((item) => matches(item, phrase))) return null;
  // The amount read against the user's own word for the food ("2 katori dal").
  const parsed = parseDescription(`${amount} ${phrase}`).items;
  if (parsed.length !== 1 || parsed[0].estimated || !(parsed[0].grams > 0)) return null;
  const { grams, pieces } = parsed[0];
  return items.map((item) => {
    if (!matches(item, phrase)) return item;
    const { pieces: _pieces, estimated: _estimated, ...rest } = item;
    return { ...rest, grams: Math.min(MAX_GRAMS, Math.round(grams)), ...(pieces !== undefined ? { pieces } : {}) };
  });
}

/**
 * What the rules made of a correction. `understood` is false when no
 * explicit intent matched, or the intent named no item on the meal: the
 * caller may then ask the model, keeping `items` (the rules' best guess,
 * usually "add what was typed") as the fallback.
 */
type CorrectionResult = { items: DetectedItem[]; understood: boolean };

/**
 * Applies a correction to a detected item list.
 *
 * @param previousItems Items currently on the meal.
 * @param correction The user's free-text correction.
 */
export function applyCorrectionRules(previousItems: DetectedItem[], correction: string): CorrectionResult {
  const text = normalize(correction);
  if (text.length === 0) return { items: previousItems, understood: true };
  const named = (phrase: string) => previousItems.some((item) => matches(item, phrase));

  const replace = REPLACE_PATTERN.exec(text) ?? NOT_PATTERN.exec(text);
  if (replace) {
    const [, oldPhrase, newPhrase] = replace;
    const removed = previousItems.filter((item) => matches(item, oldPhrase));
    const kept = previousItems.filter((item) => !matches(item, oldPhrase));
    const parsed = parseDescription(newPhrase).items;
    if (parsed.length === 0) return { items: previousItems, understood: false };

    // Carry the replaced item's weight over: "that's not chicken, it's tofu"
    // means the same portion, just a different food.
    const replacements =
      removed.length > 0 && parsed.length === 1
        ? [{ ...parsed[0], grams: removed[0].grams }]
        : parsed;

    return { items: mergeItems(kept, replacements), understood: removed.length > 0 };
  }

  const halve = HALVE_PATTERN.exec(text);
  if (halve) return { items: scaleMatching(previousItems, halve[1], 0.5), understood: named(halve[1]) };

  const double = DOUBLE_PATTERN.exec(text);
  if (double) return { items: scaleMatching(previousItems, double[1], 2), understood: named(double[1]) };

  const remove = REMOVE_PATTERN.exec(text);
  const set = remove || ADD_PATTERN.test(text) ? null : setAmount(previousItems, text);
  if (set) return { items: set, understood: true };

  // "actually 3 boiled eggs and only half bowl poha": update matching items in place.
  if (!remove && !ADD_PATTERN.test(text) && /^(?:actually|only|just|about|around)\b/.test(text)) {
    const clauses = text.split(/\s*(?:,|;|\band\b)\s*/).map(stripHedges).filter(Boolean);
    let updated = [...previousItems];
    let hitAny = false;
    for (const clause of clauses) {
      const parsed = parseDescription(clause).items;
      if (parsed.length !== 1 || parsed[0].estimated || !(parsed[0].grams > 0)) continue;
      const target = parsed[0];
      if (!updated.some((item) => matches(item, target.name))) continue;
      updated = updated.map((item) => {
        if (!matches(item, target.name)) return item;
        const { pieces: _pieces, estimated: _estimated, ...rest } = item;
        return {
          ...rest,
          grams: Math.min(MAX_GRAMS, Math.round(target.grams)),
          ...(target.pieces !== undefined ? { pieces: target.pieces } : {}),
        };
      });
      hitAny = true;
    }
    if (hitAny) return { items: updated, understood: true };
  }

  if (remove) {
    const kept = previousItems.filter((item) => !matches(item, remove[1]));
    // Refuse to empty the meal on an ambiguous phrase.
    if (kept.length === 0) return { items: previousItems, understood: false };
    return { items: kept, understood: kept.length < previousItems.length };
  }

  const add = ADD_PATTERN.exec(text);
  const additions = parseDescription(add ? add[1] : text).items;
  if (additions.length === 0) return { items: previousItems, understood: false };

  // An explicit "add ..." is understood; bare text is only a guess at one.
  return { items: mergeItems(previousItems, additions), understood: add !== null };
}

/** True when the correction text names `item` (used to vet the model's edits). */
export function correctionNames(item: DetectedItem, correction: string): boolean {
  return matches(item, correction);
}
