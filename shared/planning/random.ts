/**
 * Seeded randomness for the plan engines. Pure TypeScript (no node:crypto) so
 * the engines can later run on the device. Nothing under plans/ may call
 * Math.random: every choice comes from a seed, so the same request always
 * gives the same plan.
 */

/** cyrb53, folded to an unsigned 32-bit seed. */
export function hash32(input: string): number {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h1 ^ h2) >>> 0;
}

/** JSON with object keys sorted, so equal values always hash the same. */
export function stableStringify(value: unknown): string {
  if (value === null || typeof value !== "object") return (JSON.stringify(value) as string | undefined) ?? "null";
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj)
    .filter((k) => obj[k] !== undefined)
    .sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableStringify(obj[k])}`).join(",")}}`;
}

export type Rng = () => number;

/** mulberry32: a small, fast PRNG returning floats in [0, 1). */
export function mulberry32(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Picks one item with probability proportional to its weight. */
export function weightedPick<T>(rng: Rng, items: readonly T[], weights: readonly number[]): T {
  if (items.length === 0) throw new Error("weightedPick: no items");
  const total = weights.reduce((sum, w) => sum + Math.max(0, w), 0);
  if (total <= 0) return items[0];
  let roll = rng() * total;
  for (let i = 0; i < items.length; i++) {
    roll -= Math.max(0, weights[i] ?? 0);
    if (roll < 0) return items[i];
  }
  return items[items.length - 1];
}

/**
 * Sorts by score (highest first, ties broken by `key`) and makes a seeded,
 * weighted pick among the top few. Items scoring far below the best are never
 * picked, so a heavy penalty works as a soft exclusion.
 */
export function pickTopK<T>(
  rng: Rng,
  scored: readonly { item: T; score: number; key: string }[],
  weights: readonly number[] = [0.5, 0.3, 0.2],
  maxGap = 50
): T {
  if (scored.length === 0) throw new Error("pickTopK: no items");
  const sorted = [...scored].sort((a, b) => b.score - a.score || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
  const best = sorted[0].score;
  const top = sorted.slice(0, weights.length).filter((s) => s.score >= best - maxGap);
  return weightedPick(
    rng,
    top.map((s) => s.item),
    weights.slice(0, top.length)
  );
}
