import type { MacroNutrients } from "../../../../shared/domain";
import { headTokens, tokenize } from "../fdc/tokenize";
import { tokenMatchesWithSynonyms } from "../fdc/synonyms";

/**
 * Deterministic ranking of FDC candidates against a detected item name.
 *
 * This replaces the LLM "pick the right FDC row" step. The LLM was doing fuzzy
 * string matching with extra steps; scoring it explicitly is faster, free, and
 * reproducible — the same photo or description always resolves to the same food.
 *
 * The tokenizer lives in `lib/fdc/tokenize` because the bundled database's search
 * index is built with it too.
 */

export type Candidate = {
  fdcId: number;
  name: string;
  category: string | null;
  dataType: string;
  macros: MacroNutrients;
};

export type ScoredCandidate = Candidate & { score: number };

/**
 * Words marking a candidate as a component, derivative or by-product rather than
 * the food itself.
 *
 * These exist because FDC is full of rows like "Roll, white, hamburger bun",
 * "Snacks, bagel chips", "Topping from cheese pizza" and "Salad dressing,
 * caesar dressing". Each shares most of its tokens with the query and is short,
 * so pure token scoring ranks them at the top — and logging one attributes
 * wildly wrong nutrients. Caesar salad resolving to caesar dressing turned a
 * 200 g salad into 1085 kcal in testing.
 *
 * A marker only penalizes when the query itself does not mention it, so
 * "tomato sauce" and "olive oil" still resolve normally.
 */
const DERIVATIVE_MARKERS = [
  "bun",
  "roll",
  "chips",
  "snacks",
  "topping",
  "dressing",
  "sauce",
  "gravy",
  "juice",
  "powder",
  "powdered",
  "mix",
  "concentrate",
  "syrup",
  "candy",
  "infant",
  "baby",
  "formula",
  "extract",
  "paste",
  "puree",
  "crust",
  "filling",
  "batter",
  "breading",
  "imitation",
  "substitute",
  "flavored",
];

/**
 * FDC data types, most trustworthy first. Foundation entries are lab-analysed
 * with full metadata; Survey (FNDDS) entries are modelled from other rows.
 */
const DATA_TYPE_WEIGHT: Record<string, number> = {
  Foundation: 1,
  "SR Legacy": 0.94,
  "Survey (FNDDS)": 0.88,
  Branded: 0.6,
};

/** Preparation words worth matching on: they move calories a lot. */
const PREPARATION_WORDS = [
  "raw",
  "cooked",
  "boiled",
  "grilled",
  "roasted",
  "fried",
  "baked",
  "steamed",
  "canned",
  "dried",
  "frozen",
];

/**
 * Scores one candidate against the query, roughly in the range 0 to 1.
 *
 * Weights were chosen so that name coverage dominates, specificity breaks ties,
 * and data-type quality only matters between otherwise equal matches.
 */
function scoreCandidate(candidate: Candidate, queryTokens: string[]): number {
  const candidateTokens = tokenize(candidate.name);
  if (candidateTokens.length === 0 || queryTokens.length === 0) return 0;

  const candidateSet = new Set(candidateTokens);

  // How much of what the user asked for is present.
  const matched = queryTokens.filter((token) =>
    candidateTokens.some((candidateToken) => tokenMatchesWithSynonyms(candidateToken, token))
  ).length;
  const coverage = matched / queryTokens.length;

  // How much of the candidate is unexplained by the query. "chicken breast"
  // should beat "chicken breast, marinated, with skin, restaurant-style".
  const extraTokens = candidateTokens.length - matched;
  const specificity = 1 / (1 + Math.max(0, extraTokens) * 0.18);

  const dataTypeWeight = DATA_TYPE_WEIGHT[candidate.dataType] ?? 0.7;

  // Preparation agreement: reward a match, punish a direct contradiction.
  let preparation = 1;
  const queryPrep = PREPARATION_WORDS.filter((word) =>
    queryTokens.includes(word)
  );
  if (queryPrep.length > 0) {
    const candidatePrep = PREPARATION_WORDS.filter((word) =>
      candidateSet.has(word)
    );
    if (candidatePrep.some((word) => queryPrep.includes(word))) {
      preparation = 1.15;
    } else if (candidatePrep.length > 0) {
      preparation = 0.75;
    }
  }

  // Rows with no macro data at all are unusable downstream.
  const { protein, fat, carbs } = candidate.macros;
  const hasMacros = protein > 0 || fat > 0 || carbs > 0;

  // The head of the description should be the food the query asked for, not a
  // relative of it. Rewards "Broccoli, cooked" over "Broccoli raab, cooked".
  const head = headTokens(candidate.name);
  const headExplained =
    head.length > 0 &&
    head.every((token) =>
      queryTokens.some((queryToken) => tokenMatchesWithSynonyms(token, queryToken))
    );
  const headBonus = headExplained ? 1.25 : 1;

  // Components and by-products of the queried food, which would attribute the
  // wrong nutrients entirely.
  //
  // Only the head segment is examined. FDC legitimately mentions components in
  // qualifiers — "Pizza, cheese topping, regular crust, frozen, cooked" is the
  // pizza — whereas "Topping from cheese pizza" and "Roll, white, hamburger bun"
  // announce the component up front.
  const isDerivative = DERIVATIVE_MARKERS.some(
    (marker) =>
      head.includes(marker) &&
      !queryTokens.some((queryToken) => tokenMatchesWithSynonyms(queryToken, marker))
  );
  const derivativePenalty = isDerivative ? 0.4 : 1;

  const base = coverage * 0.7 + specificity * 0.3;
  return (
    base *
    dataTypeWeight *
    preparation *
    headBonus *
    derivativePenalty *
    (hasMacros ? 1 : 0.4)
  );
}

/**
 * True when the food's name accounts for at least half of the query's words.
 * One loose hit in a sentence ("my knee hurts", "Bread, kneel down") is not a match.
 */
export function coversQuery(query: string, foodName: string): boolean {
  const queryTokens = tokenize(query);
  const foodTokens = tokenize(foodName);
  const matched = queryTokens.filter((token) => foodTokens.some((other) => tokenMatchesWithSynonyms(other, token)));
  return matched.length > 0 && matched.length * 2 >= queryTokens.length;
}

/** Scores and sorts candidates, best first. */
function rankCandidates(
  query: string,
  candidates: Candidate[]
): ScoredCandidate[] {
  const queryTokens = tokenize(query);
  return candidates
    .map((candidate) => ({
      ...candidate,
      score: scoreCandidate(candidate, queryTokens),
    }))
    .sort((a, b) => b.score - a.score);
}

/**
 * Minimum score for a match to be trusted.
 *
 * Below this, the candidates share almost nothing with the query and logging one
 * would silently attribute the wrong nutrients.
 */
const MIN_MATCH_SCORE = 0.25;

/**
 * All trustworthy candidates for a query, best first.
 *
 * Returned as a list rather than a single pick because the top candidate's FDC
 * detail record sometimes 404s (some search results, especially restaurant and
 * survey-linked rows, have no fetchable detail). The caller walks the list until
 * one resolves, instead of dropping the item on the first miss.
 */
export function rankAcceptableCandidates(
  query: string,
  candidates: Candidate[]
): ScoredCandidate[] {
  return rankCandidates(query, candidates).filter(
    (candidate) => candidate.score >= MIN_MATCH_SCORE
  );
}
