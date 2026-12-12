import type { CulinaryPreference, DietaryPreference } from "@/shared/plans";
import { getFoodDatabaseForCulinary, isFoodAllowed } from "@/shared/plans/regionalDatabases";

/** Words too small or too general to leave out on their own. */
const STOP_WORDS = new Set(["with", "and", "the", "of", "in", "on", "a"]);

/**
 * What a user can search for to leave out of a plan: every food the plan
 * could pick for this cuisine and diet ("Besan Chilla"), plus each word of
 * those names on its own ("Chilla", which leaves out every chilla). The
 * plan engine matches these as whole words, so "Roti" leaves out Jowar Roti too.
 */
export function dislikeCandidates(
  culinary: CulinaryPreference,
  country: string | undefined,
  diet: DietaryPreference,
): string[] {
  const { database } = getFoodDatabaseForCulinary(culinary, country);
  const byKey = new Map<string, string>();
  const add = (term: string) => {
    const key = term.toLowerCase();
    if (key.length >= 3 && !STOP_WORDS.has(key) && !byKey.has(key)) byKey.set(key, term);
  };
  for (const food of database) {
    if (!isFoodAllowed(food, diet, [])) continue;
    add(food.label);
    for (const word of food.label.split(/[\s/&,()-]+/)) add(word);
  }
  return [...byKey.values()];
}

/**
 * The last plan's foods the new diet still allows, so switching Non-veg to
 * Jain doesn't offer to leave out egg bhurji or fish (ISS-024). A name not in
 * the food list (an old or model-written food) is kept unless its words name
 * a food the diet forbids.
 */
export function allowedPlanFoods(
  names: readonly string[],
  culinary: CulinaryPreference,
  country: string | undefined,
  diet: DietaryPreference,
): string[] {
  const { database } = getFoodDatabaseForCulinary(culinary, country);
  const byName = new Map<string, (typeof database)[number]>();
  for (const food of database) {
    byName.set(food.name.toLowerCase(), food);
    byName.set(food.label.toLowerCase(), food);
  }
  const strip = (name: string) => name.replace(/\s*\(.*?\)/g, "").trim().toLowerCase();
  return names.filter((name) => {
    const food = byName.get(name.toLowerCase()) ?? byName.get(strip(name));
    return food === undefined || isFoodAllowed(food, diet, []);
  });
}

/**
 * Candidates matching what the user typed, best first: names that start
 * with it, then names with a word that starts with it, then any that
 * contain it; shorter (more general) names first within each.
 */
export function searchDislikes(query: string, candidates: readonly string[], limit = 8): string[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const rank = (term: string): number => {
    const t = term.toLowerCase();
    if (t.startsWith(q)) return 0;
    if (t.split(/\s+/).some((w) => w.startsWith(q))) return 1;
    return t.includes(q) ? 2 : -1;
  };
  return candidates
    .map((term) => ({ term, r: rank(term) }))
    .filter((c) => c.r >= 0)
    .sort((a, b) => a.r - b.r || a.term.length - b.term.length || a.term.localeCompare(b.term))
    .slice(0, limit)
    .map((c) => c.term);
}
