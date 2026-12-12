import { tokenize, tokenMatches } from "./tokenize";

/**
 * Regional Food Synonym Clusters:
 * Groups of equivalent food names across UK, US, South Asia (IN), Australia (AU), France (FR), etc.
 */
export const SYNONYM_CLUSTERS: string[][] = [
  // Aubergine (UK/FR) ↔ Eggplant (US) ↔ Brinjal (IN)
  ["aubergine", "eggplant", "brinjal", "melongene"],

  // Coriander (UK/IN) ↔ Cilantro (US)
  ["coriander", "cilantro", "chinese parsley", "dhania"],

  // Courgette (UK/FR) ↔ Zucchini (US)
  ["courgette", "zucchini", "baby marrow"],

  // Capsicum (IN/AU) ↔ Bell Pepper (US)
  ["capsicum", "bell pepper", "sweet pepper", "paprika"],

  // Paneer (IN) ↔ Cottage Cheese (US)
  ["paneer", "cottage cheese", "chenna"],

  // Roti / Chapati (IN) ↔ Flatbread / Tortilla (US)
  ["roti", "chapati", "phulka", "flatbread", "tortilla", "khubz"],

  // Minced Meat (UK/AU) ↔ Ground Beef (US)
  ["minced meat", "ground beef", "minced beef", "ground meat", "mince"],

  // Rocket (UK/AU) ↔ Arugula (US)
  ["rocket", "arugula", "roquette"],

  // Spring Onion (UK/AU) ↔ Scallion (US) ↔ Green Onion
  ["spring onion", "scallion", "green onion", "shallot"],

  // Prawn (UK/AU/IN) ↔ Shrimp (US)
  ["prawn", "shrimp"],

  // Beetroot (UK/AU/IN) ↔ Beet (US)
  ["beetroot", "beet", "beets", "chukandar"],

  // Chickpeas ↔ Garbanzo Beans ↔ Chana
  ["chickpeas", "chickpea", "garbanzo", "garbanzo beans", "chana", "bengal gram"],

  // Kidney Beans ↔ Rajma
  ["kidney beans", "red kidney beans", "rajma"],

  // Porridge (UK) ↔ Oatmeal (US)
  ["porridge", "oatmeal", "rolled oats", "oats"],

  // Swede (UK) ↔ Rutabaga (US)
  ["swede", "rutabaga", "neep"],

  // Okra (US) ↔ Ladyfinger (IN) ↔ Bhindi ↔ Gombo (FR)
  ["ladyfinger", "okra", "bhindi", "gombo"],

  // Semolina ↔ Suji / Rava (IN)
  ["semolina", "suji", "sooji", "rava"],

  // Cornflour (UK/AU) ↔ Cornstarch (US)
  ["cornflour", "cornstarch"],

  // Sweet Potato ↔ Shakarkandi
  ["sweet potato", "shakarkandi", "yam"],

  // Green Beans ↔ French Beans ↔ String Beans
  ["french beans", "green beans", "string beans", "snap beans"],

  // Golden Raisins ↔ Sultanas (UK/AU)
  ["golden raisins", "sultanas", "kishmish"],

  // Baking Soda (US) ↔ Bicarbonate of Soda (UK/AU)
  ["baking soda", "bicarbonate of soda", "sodium bicarbonate"],

  // All-Purpose Flour (US) ↔ Plain Flour (UK) ↔ Maida (IN)
  ["all purpose flour", "plain flour", "maida", "white flour"],

  // Whole Wheat Flour ↔ Atta (IN)
  ["whole wheat flour", "atta", "wheat flour"],

  // Whisky (UK/IN) ↔ Whiskey (US, how FDC spells it): "1 whisky" logged 0 kcal (ISS-026)
  ["whisky", "whiskey", "scotch", "bourbon"],
];

/**
 * Normalized lookup map: normalized term -> array of synonym terms
 */
const SYNONYM_MAP = new Map<string, string[]>();

// Initialize bidirectional synonym map
for (const cluster of SYNONYM_CLUSTERS) {
  for (const term of cluster) {
    const key = term.trim().toLowerCase();
    const existing = SYNONYM_MAP.get(key) ?? [];
    const others = cluster.filter((t) => t.trim().toLowerCase() !== key);
    SYNONYM_MAP.set(key, Array.from(new Set([...existing, ...others])));
  }
}

/**
 * Returns all direct synonyms for a given food term.
 * e.g. "aubergine" -> ["eggplant", "brinjal", "melongene"]
 */
export function getSynonymsForTerm(term: string): string[] {
  const clean = term.trim().toLowerCase();
  if (SYNONYM_MAP.has(clean)) {
    return SYNONYM_MAP.get(clean) ?? [];
  }

  // Also check individual tokens if multi-word term wasn't found directly
  const tokens = clean.split(/\s+/);
  const found: string[] = [];
  for (const token of tokens) {
    const syns = SYNONYM_MAP.get(token);
    if (syns) found.push(...syns);
  }

  return Array.from(new Set(found));
}

/**
 * Expands an array of search tokens with their regional synonyms and alias tokens.
 * e.g. ["aubergine"] -> ["aubergine", "eggplant", "brinjal"]
 * e.g. ["capsicum"] -> ["capsicum", "pepper", "bell"]
 */
export function expandTokensWithSynonyms(tokens: string[]): string[] {
  const result = new Set<string>(tokens);

  // Check full combined term
  const combined = tokens.join(" ").toLowerCase();
  const directSyns = SYNONYM_MAP.get(combined);
  if (directSyns) {
    for (const syn of directSyns) {
      for (const t of tokenize(syn)) {
        result.add(t);
      }
    }
  }

  // Check each individual token
  for (const token of tokens) {
    const syns = SYNONYM_MAP.get(token.toLowerCase());
    if (syns) {
      for (const syn of syns) {
        for (const t of tokenize(syn)) {
          result.add(t);
        }
      }
    }
  }

  return Array.from(result);
}

/**
 * Expands a food query string into an array of alternate query variations with synonyms substituted.
 * e.g. "roasted aubergine" -> ["roasted aubergine", "roasted eggplant", "roasted brinjal"]
 */
export function expandQueryWithSynonyms(query: string): string[] {
  const lower = query.toLowerCase().trim();
  const variations = new Set<string>([query]);

  for (const cluster of SYNONYM_CLUSTERS) {
    for (const term of cluster) {
      const regex = new RegExp(`\\b${term}\\b`, "i");
      if (regex.test(lower)) {
        for (const replacement of cluster) {
          if (replacement.toLowerCase() !== term.toLowerCase()) {
            variations.add(lower.replace(regex, replacement));
          }
        }
      }
    }
  }

  return Array.from(variations);
}

/**
 * Token equality test with synonym awareness.
 * Returns true if a and b match directly, have prefix match, or are known synonyms.
 */
export function tokenMatchesWithSynonyms(a: string, b: string): boolean {
  if (tokenMatches(a, b)) return true;

  const aSyns = getSynonymsForTerm(a);
  if (aSyns.some((syn) => tokenize(syn).some((t) => tokenMatches(t, b)))) {
    return true;
  }

  const bSyns = getSynonymsForTerm(b);
  if (bSyns.some((syn) => tokenize(syn).some((t) => tokenMatches(t, a)))) {
    return true;
  }

  return false;
}

/**
 * Builds a search query structure injecting synonyms into search builders.
 */
export function buildSynonymSearchQuery(baseQuery: string): {
  originalQuery: string;
  expandedQueries: string[];
  expandedTokens: string[];
} {
  const originalQuery = baseQuery.trim();
  const baseTokens = tokenize(originalQuery);
  const expandedTokens = expandTokensWithSynonyms(baseTokens);
  const expandedQueries = expandQueryWithSynonyms(originalQuery);

  return {
    originalQuery,
    expandedQueries,
    expandedTokens,
  };
}

/**
 * Injects synonyms into a SQLite WHERE query builder for searching food items.
 * e.g. column LIKE ? OR column LIKE ? ... with params ['%aubergine%', '%eggplant%', '%brinjal%']
 */
export function buildSqliteSynonymWhereClause(
  column: string,
  query: string
): { sql: string; params: string[] } {
  const synonyms = expandQueryWithSynonyms(query);
  const clauses: string[] = [];
  const params: string[] = [];

  for (const term of synonyms) {
    clauses.push(`${column} LIKE ?`);
    params.push(`%${term}%`);
  }

  return {
    sql: clauses.length > 0 ? `(${clauses.join(" OR ")})` : "1=1",
    params,
  };
}
