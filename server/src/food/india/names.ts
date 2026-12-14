/**
 * Name normalisation for matching Indian foods: one spelling per food word,
 * Hindi and English names folded together ("aloo gobi" and "potato
 * cauliflower" become the same tokens), filler words dropped. Applied the same
 * way to queries and to database names, so matching is plain set inclusion.
 */

import { canonicalWord, singular } from "../../../../shared/food/foodNames";

/** Words that don't tell foods apart. */
const FILLER = new Set([
  "a", "an", "the", "of", "with", "and", "in", "on", "to", "for",
  "ka", "ki", "ke", "aur", "wala", "wali", "saath",
  "homemade", "home", "made", "style", "indian", "fresh", "hot", "plain", "simple", "regular", "normal",
  "small", "medium", "large", "big", "bowl", "plate", "cup", "glass", "piece", "pieces", "serving", "portion",
  "nfs", "average",
]);

/** Words saying the food was weighed raw or dry. */
export const RAW_WORDS = new Set(["raw", "uncooked", "dry", "dried", "flour", "atta"]);

/** Lowercased, accent-free tokens with canonical spellings, filler dropped, de-duplicated. */
export function tokens(text: string): string[] {
  const words = text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[’']s\b/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .split(" ")
    .filter(Boolean);
  const out: string[] = [];
  for (const word of words) {
    if (FILLER.has(word) || FILLER.has(singular(word))) continue;
    const t = canonicalWord(word);
    if (!out.includes(t)) out.push(t);
  }
  return out;
}

/**
 * The names a database food answers to: the name outside brackets and each
 * bracketed name, with "a/b" alternatives spelled out ("Plain parantha/paratha"
 * → "Plain parantha", "Plain paratha"). IFCT's "Wheat flour, atta" style
 * names stay one variant.
 */
export function nameVariants(name: string): string[] {
  const groups: string[] = [];
  const outside = name.replace(/\(([^)]*)\)/g, (_, inner: string) => {
    groups.push(inner);
    return " ";
  });
  const variants = new Set<string>();
  for (const group of [outside, ...groups]) {
    // "Dahi bhaat/Dahi chawal/ Perugu annam" lists whole names; "parantha/paratha" swaps one word.
    const parts = group.split(/\s*\/\s*/);
    const wholeNames = parts.length > 1 && parts.every((p) => p.trim().includes(" "));
    if (wholeNames) {
      for (const p of parts) if (p.trim()) variants.add(p.trim());
      continue;
    }
    let expanded = [""];
    for (const word of group.split(/\s+/).filter(Boolean)) {
      const alternatives = word.split("/").filter(Boolean);
      expanded = expanded.flatMap((prefix) => alternatives.map((alt) => `${prefix} ${alt}`)).slice(0, 8);
    }
    for (const v of expanded) if (v.trim()) variants.add(v.trim());
  }
  return [...variants];
}
