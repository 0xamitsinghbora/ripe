/**
 * Resolves every food catalog query to a single FDC row, once, at build time.
 *
 *   npm run food-db:pins            report only, writes nothing
 *   npm run food-db:pins -- --write regenerate src/food/fdc/queryPins.ts
 *
 * Why this exists: recognition used to go photo -> CLIP label -> live text search
 * -> heuristic ranking, re-deciding which FDC row a food means on every single
 * scan. Nobody ever saw which row won. Resolving here instead makes the choice
 * reviewable, reproducible, and a map lookup at runtime.
 *
 * Pins are keyed by query string rather than by catalog entry, so the many dish
 * components that share a query ("ground beef, raw" appears in five dishes)
 * collapse to one reviewed decision.
 */

import { writeFile } from "node:fs/promises";
import path from "node:path";

import { tokenize, tokenMatches } from "../../src/food/fdc/tokenize";
import {
  rankAcceptableCandidates,
  type ScoredCandidate,
} from "../../src/food/meal/rankCandidates";
import { FOOD_CATALOG } from "../../src/food/catalog/foodCatalog";
import loadBuilt from "./loadBuilt";
import { first, lookup } from "../../src/lib/safeAccess";

const PINS_FILE = path.join("src", "food", "fdc", "queryPins.ts");

/**
 * Hand-corrected pins, applied after ranking.
 *
 * Ranking is good but not clairvoyant: it scores string similarity and data-type
 * quality, and cannot know that a catalog entry's aliases describe skin-on
 * chicken. Each entry here records a decision a human made about which row the
 * catalog actually means.
 *
 * Keep this small. A growing list is a signal that `rankCandidates` or the
 * catalog query needs fixing instead.
 */
const MANUAL_PINS: Record<string, { fdcId: number; because: string }> = {
  "water, tap": {
    fdcId: 173647, // Beverages, water, tap, drinking
    because:
      'ranking put "Beverages, coffee, brewed, prepared with tap water" first — it shares "tap water" — logging a glass of water as coffee',
  },
  "chickpeas, cooked": {
    fdcId: 173757, // Chickpeas (garbanzo beans, bengal gram), mature seeds, cooked, boiled, without salt
    because:
      'ranking picked "Beans, chili, barbecue, ranch style, cooked", a sauced bean dish, over plain boiled chickpeas (chana), the food the entry names',
  },
  "protein shake with milk": {
    fdcId: 2710726, // Nutritional drink or shake, high protein, ready-to-drink, NFS
    because:
      'ranking picked "Milk shakes, thick chocolate", a dessert at a fraction of the protein; the high-protein ready-to-drink shake is what the entry means',
  },
  "chicken thigh, raw": {
    fdcId: 2727567, // Chicken, thigh, meat and skin, raw
    because:
      'the catalog entry\'s alias is "uncooked chicken thigh with skin" and its 111 g portion is a bone-in thigh, but ranking preferred the boneless skinless row at 7.9 g fat against 13.4 g',
  },
  granola: {
    fdcId: 2708461, // Cereal, granola
    because:
      'tied on score with "Cookie, granola", which is a biscuit rather than the cereal a photo of granola shows',
  },
  "fish sticks, breaded": {
    fdcId: 174195, // Fish, fish sticks, frozen, prepared
    because:
      'ranking put "Bread, sticks, plain" first — it shares "sticks" and is short, but it is bread at 68 g carbs against fish at 22 g',
  },
  "meatballs, beef": {
    fdcId: 171638, // Meatballs, frozen, Italian style
    because:
      "ranking preferred raw ground beef, which is the ingredient rather than the cooked food and understates fat",
  },
  "pork, shredded, cooked": {
    fdcId: 167846, // Pork, fresh, shoulder, whole, separable lean only, cooked, roasted
    because:
      'ranking preferred cooked bacon at 36 g fat; shredded pork is roasted shoulder, which is the cut pulled pork is actually made from',
  },
  "potatoes, french fried": {
    fdcId: 2709463, // Potato, french fries, from frozen, fried
    because:
      'ranking preferred "frozen, unprepared" wedges — the uncooked product, missing the frying fat that makes fries what they are',
  },
};

type Resolution = {
  query: string;
  /** Where the query comes from, for the report. */
  origins: string[];
  fdcId: number | null;
  name: string | null;
  dataType: string | null;
  score: number;
  /** Runner-up, so a near-tie is visible in review. */
  runnerUp: { fdcId: number; name: string; score: number } | null;
  /** Set when `MANUAL_PINS` overrode what ranking chose. */
  override: { because: string; rankedFdcId: number | null } | null;
  /** Set when the generic-preference tie-break moved the pick. */
  generalized: { from: string; to: string } | null;
};

/**
 * Score window inside which the most generic candidate wins.
 *
 * Foundation rows are more granular than SR Legacy's — cultivars, ripeness
 * stages, cuts — and Foundation's higher data-type weight (1.0 against 0.94)
 * slightly outruns `rankCandidates`' penalty for the extra qualifier those
 * descriptions carry. So "banana, raw" lands on "Bananas, overripe, raw" (20.1 g
 * carbs) ahead of the generic "Bananas, raw" (22.8 g), and "apple, raw" lands on
 * a named cultivar.
 *
 * Retuning the runtime weights would ripple into free-text search, so the
 * correction lives here instead: among candidates effectively tied with the
 * winner, prefer the one describing the plainest version of the food. Which is
 * the judgment a reviewer would apply by hand anyway, applied consistently.
 *
 * Matches `MIN_MARGIN` in `identifyFood`, where the same threshold defines "close
 * enough to be a genuine contender".
 */
const GENERIC_PREFERENCE_WINDOW = 0.03;

/**
 * Picks the plainest of the effectively-tied top candidates.
 *
 * "Plainer" is not simply "shorter". A candidate qualifies only when every word
 * in its description also appears in the top-ranked one, so it can drop
 * qualifiers but never introduce a new idea. Ranking by token count alone swapped
 * "Egg, whole, cooked, scrambled" for "Eggs, scrambled, frozen mixture" and
 * "Chicken, roasted" for "Chicken, chicken roll, roasted" — shorter descriptions
 * of different foods.
 *
 * With the subset rule, "Bananas, raw" still beats "Bananas, overripe, raw" and
 * "Butter, salted" still beats "Butter, stick, salted", because those really are
 * the same food with a qualifier removed.
 *
 * Ties fall back to score, then to the lowest FDC id so a rebuild is
 * deterministic.
 */
function preferGeneric(ranked: ScoredCandidate[]): ScoredCandidate | undefined {
  const best = first(ranked);
  if (!best) return undefined;

  const bestTokens = tokenize(best.name);

  const isPlainerVariant = (candidate: ScoredCandidate): boolean => {
    const candidateTokens = tokenize(candidate.name);
    if (candidateTokens.length >= bestTokens.length) return false;
    return candidateTokens.every((token) =>
      bestTokens.some((bestToken) => tokenMatches(bestToken, token))
    );
  };

  const contenders = ranked.filter(
    (candidate) =>
      best.score - candidate.score <= GENERIC_PREFERENCE_WINDOW &&
      isPlainerVariant(candidate)
  );

  return contenders.reduce((chosen, candidate) => {
    const candidateTokens = tokenize(candidate.name).length;
    const chosenTokens = tokenize(chosen.name).length;
    if (candidateTokens !== chosenTokens) {
      return candidateTokens < chosenTokens ? candidate : chosen;
    }
    if (candidate.score !== chosen.score) {
      return candidate.score > chosen.score ? candidate : chosen;
    }
    return candidate.fdcId < chosen.fdcId ? candidate : chosen;
  }, best);
}

/** Every distinct query the catalog can ask for, with where it came from. */
function collectQueries(): Map<string, string[]> {
  const queries = new Map<string, string[]>();

  const add = (query: string, origin: string) => {
    const existing = queries.get(query);
    if (existing) existing.push(origin);
    else queries.set(query, [origin]);
  };

  for (const entry of FOOD_CATALOG) {
    // Mirrors `expandEntry` exactly: an entry with components is looked up per
    // component and its own query is never used, so pinning it would report
    // phantom failures for dishes that have no single FDC row — which is why
    // they were decomposed in the first place.
    if (entry.components && entry.components.length > 0) {
      for (const component of entry.components) {
        add(component.query, `${entry.label} component`);
      }
      continue;
    }
    add(entry.query ?? entry.label, entry.label);
  }

  return queries;
}

function formatPinsModule(resolutions: Resolution[]): string {
  const resolved = resolutions.filter(
    (resolution): resolution is Resolution & { fdcId: number } =>
      resolution.fdcId !== null
  );

  const lines = resolved
    .slice()
    .sort((a, b) => a.query.localeCompare(b.query))
    .map(
      (resolution) =>
        `  ${JSON.stringify(resolution.query)}: ${String(resolution.fdcId)}, // ${
          // FDC descriptions carry the odd non-breaking space, which lint rejects.
          (resolution.name ?? "").replace(/\s+/g, " ")
        }`
    );

  return `/**
 * Catalog query to FDC row, generated by \`npm run food-db:pins -- --write\`.
 *
 * DO NOT EDIT BY HAND. Regenerate after changing \`src/food/catalog/foodCatalog.ts\` or
 * rebuilding the bundled database, and review the diff — a changed pin means a
 * food now resolves to different nutrients.
 *
 * Every entry was produced by running the real retrieval and ranking path over
 * the bundled database, so a pin is the answer search would have given, frozen so
 * it cannot drift and can be corrected by hand where ranking picked badly.
 *
 * A query absent from this map falls back to live local search, which is also
 * what happens for free-text meal descriptions.
 */

export const QUERY_PINS: Record<string, number> = {
${lines.join("\n")}
};

/** Pinned row for a query, or undefined when it should fall back to search. */
export function pinnedFdcId(query: string): number | undefined {
  return QUERY_PINS[query];
}
`;
}

async function main(): Promise<void> {
  const shouldWrite = process.argv.includes("--write");
  const { store } = await loadBuilt();

  const queries = collectQueries();
  const resolutions: Resolution[] = [];

  for (const [query, origins] of queries) {
    const ranked = rankAcceptableCandidates(query, store.searchCandidates(query));
    const topRanked = first(ranked);
    const best = preferGeneric(ranked);
    const second = ranked.find(
      (candidate) => candidate.fdcId !== best?.fdcId
    );

    const manual = lookup(MANUAL_PINS, query);
    const overridden = manual ? store.getFood(manual.fdcId) : null;
    if (manual && !overridden) {
      throw new Error(
        `Manual pin for "${query}" points at fdcId ${String(
          manual.fdcId
        )}, which is not in the bundled database`
      );
    }

    resolutions.push({
      query,
      origins,
      // identity.id is string | number; the pin itself holds the numeric FDC id.
      fdcId: manual && overridden ? manual.fdcId : (best?.fdcId ?? null),
      name: overridden?.name.en ?? best?.name ?? null,
      dataType: best?.dataType ?? null,
      score: best?.score ?? 0,
      runnerUp: second
        ? { fdcId: second.fdcId, name: second.name, score: second.score }
        : null,
      override: manual
        ? { because: manual.because, rankedFdcId: best?.fdcId ?? null }
        : null,
      generalized:
        best && topRanked && best.fdcId !== topRanked.fdcId
          ? { from: topRanked.name, to: best.name }
          : null,
    });
  }

  const unresolved = resolutions.filter((resolution) => resolution.fdcId === null);
  const overrides = resolutions.filter(
    (resolution) => resolution.override !== null
  );
  const redundantOverrides = overrides.filter(
    (resolution) => resolution.override?.rankedFdcId === resolution.fdcId
  );
  const nearTies = resolutions.filter(
    (resolution) =>
      resolution.runnerUp !== null &&
      resolution.fdcId !== null &&
      resolution.score - resolution.runnerUp.score < 0.02
  );

  console.log(
    `${String(queries.size)} distinct catalog queries · ${String(
      resolutions.length - unresolved.length
    )} resolved · ${String(unresolved.length)} unresolved`
  );

  if (unresolved.length > 0) {
    console.log("\nUnresolved (these items would be dropped from a meal):");
    for (const resolution of unresolved) {
      console.log(
        `  ${resolution.query}  [${resolution.origins.join(", ")}]`
      );
    }
  }

  const generalized = resolutions.filter(
    (resolution) => resolution.generalized !== null
  );
  if (generalized.length > 0) {
    console.log(
      `\nGeneric preference moved ${String(generalized.length)} pins off the top-ranked row:`
    );
    for (const resolution of generalized) {
      console.log(`  ${resolution.query}`);
      console.log(`    was ${resolution.generalized?.from ?? ""}`);
      console.log(`    now ${resolution.generalized?.to ?? ""}`);
    }
  }

  if (overrides.length > 0) {
    console.log(`\nHand-corrected pins (${String(overrides.length)}):`);
    for (const resolution of overrides) {
      console.log(
        `  ${resolution.query} → ${String(resolution.fdcId)} ${resolution.name ?? ""}`
      );
      console.log(`    because ${resolution.override?.because ?? ""}`);
    }
  }

  if (redundantOverrides.length > 0) {
    console.log(
      "\nOverrides that now agree with ranking and can be deleted from MANUAL_PINS:"
    );
    for (const resolution of redundantOverrides) {
      console.log(`  ${resolution.query}`);
    }
  }

  if (nearTies.length > 0) {
    console.log(
      `\nNear-ties worth a look (${String(nearTies.length)}) — the runner-up is a genuine contender:`
    );
    for (const resolution of nearTies) {
      console.log(`  ${resolution.query}`);
      console.log(
        `    → ${resolution.score.toFixed(3)} ${String(resolution.fdcId)} ${resolution.name ?? ""}`
      );
      console.log(
        `      ${resolution.runnerUp?.score.toFixed(3)} ${String(
          resolution.runnerUp?.fdcId
        )} ${resolution.runnerUp?.name ?? ""}`
      );
    }
  }

  if (shouldWrite) {
    await writeFile(PINS_FILE, formatPinsModule(resolutions));
    console.log(`\nWrote ${PINS_FILE}`);
  } else {
    console.log("\nReport only. Re-run with --write to regenerate the pins file.");
  }
}

main().catch((error: unknown) => {
  console.error(`\n${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
});
