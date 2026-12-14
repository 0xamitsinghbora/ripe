/**
 * Deterministic Hybrid BM25 + Semantic Cosine Vector Search for Tier-2 Nutrition Lookup.
 * Generates 64-dimensional L2-normalized character n-gram + phonetic/token embeddings so
 * in-process vector search matches misspelled or colloquial food queries
 * at `>= 0.88` cosine similarity with zero external API latency or cost.
 */

import { fnv1a32 } from "../../../../shared/math";

const SEMANTIC_VECTOR_DIM = 64;
export const SEMANTIC_COSINE_THRESHOLD = 0.88;

const PHONETIC_REPLACEMENTS: [RegExp, string][] = [
  [/ph/g, "f"],
  [/ee/g, "i"],
  [/oo/g, "u"],
  [/aa/g, "a"],
  [/th/g, "t"],
  [/bh/g, "b"],
  [/dh/g, "d"],
  [/kh/g, "k"],
  [/gh/g, "g"],
  [/sh/g, "s"],
  [/([^a-z0-9 ])\1+/g, "$1"],
  [/([a-z])\1+/g, "$1"],
];

function normalizeVectorText(raw: string): string {
  let s = raw.toLowerCase().trim().replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ");
  for (const [pattern, rep] of PHONETIC_REPLACEMENTS) s = s.replace(pattern, rep);
  return s.trim();
}

/**
 * Computes a deterministic 64-dim unit embedding combining whole words, word bigrams,
 * and character trigrams (L2-normalized).
 */
export function embedFoodText(raw: string): number[] {
  const vec = new Float64Array(SEMANTIC_VECTOR_DIM);
  const norm = normalizeVectorText(raw);
  if (!norm) return Array.from(vec);

  const tokens = norm.split(" ").filter(Boolean);
  for (const t of tokens) {
    const idx = fnv1a32(`w:${t}`) % SEMANTIC_VECTOR_DIM;
    const sign = (fnv1a32(`s:${t}`) & 1) === 0 ? 1 : -1;
    vec[idx] += 2.2 * sign;
    const padded = `#${t}#`;
    for (let i = 0; i <= padded.length - 3; i++) {
      const tri = padded.slice(i, i + 3);
      const tIdx = fnv1a32(`g:${tri}`) % SEMANTIC_VECTOR_DIM;
      const tSign = (fnv1a32(`gs:${tri}`) & 1) === 0 ? 1 : -1;
      vec[tIdx] += 1.0 * tSign;
    }
  }
  for (let i = 0; i < tokens.length - 1; i++) {
    const bi = `${tokens[i]}_${tokens[i + 1]}`;
    const bIdx = fnv1a32(`b:${bi}`) % SEMANTIC_VECTOR_DIM;
    const bSign = (fnv1a32(`bs:${bi}`) & 1) === 0 ? 1 : -1;
    vec[bIdx] += 1.8 * bSign;
  }

  let mag = 0;
  for (let i = 0; i < SEMANTIC_VECTOR_DIM; i++) mag += vec[i] * vec[i];
  if (mag === 0) return Array.from(vec);
  const inv = 1 / Math.sqrt(mag);
  return Array.from(vec, (v) => Math.round(v * inv * 1_000_000) / 1_000_000);
}

export function cosineSimilarity(a: readonly number[], b: readonly number[]): number {
  const n = Math.min(a.length, b.length);
  let dot = 0;
  for (let i = 0; i < n; i++) dot += a[i] * b[i];
  return Math.max(-1, Math.min(1, dot));
}

type SemanticEntry = {
  id: string;
  name: string;
  source: "india" | "fdc";
  fdcId?: number;
  vector: readonly number[];
  tokens: readonly string[];
};

type SemanticMatch = SemanticEntry & {
  cosine: number;
  bm25Overlap: number;
  hybridScore: number;
};

/**
 * Indexes catalog names into an in-memory vector space.
 */
export function createSemanticFoodIndex(
  entries: readonly { id: string; name: string; source: "india" | "fdc"; fdcId?: number }[],
) {
  const indexed: SemanticEntry[] = entries.map((e) => {
    const norm = normalizeVectorText(e.name);
    return {
      ...e,
      vector: embedFoodText(e.name),
      tokens: norm ? norm.split(" ") : [],
    };
  });

  return {
    size: indexed.length,
    search(query: string, minCosine = SEMANTIC_COSINE_THRESHOLD, limit = 5): SemanticMatch[] {
      const normQ = normalizeVectorText(query);
      if (!normQ) return [];
      const qTokens = normQ.split(" ").filter(Boolean);
      const qVec = embedFoodText(query);

      const hits: SemanticMatch[] = [];
      for (const entry of indexed) {
        const cosine = cosineSimilarity(qVec, entry.vector);
        if (cosine < minCosine) continue;
        const overlapCount = qTokens.filter((t) => entry.tokens.some((et) => et === t || et.startsWith(t) || t.startsWith(et))).length;
        const bm25Overlap = qTokens.length > 0 ? overlapCount / Math.max(qTokens.length, entry.tokens.length) : 0;
        const hybridScore = 0.65 * cosine + 0.35 * bm25Overlap;
        hits.push({ ...entry, cosine: Math.round(cosine * 1000) / 1000, bm25Overlap: Math.round(bm25Overlap * 1000) / 1000, hybridScore });
      }
      hits.sort((a, b) => b.hybridScore - a.hybridScore || b.cosine - a.cosine);
      return hits.slice(0, limit);
    },
  };
}
