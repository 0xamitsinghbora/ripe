/**
 * Honest accessors for indexed reads.
 *
 * The project compiles without `noUncheckedIndexedAccess`, so `array[0]` and
 * `record[key]` are typed as if they always resolve. The workout analytics walk
 * sparse, date-keyed records and possibly-empty log arrays, where a miss is
 * normal. These helpers restore the `| undefined` that the reads really have,
 * so the runtime guards around them are both required and type-checked.
 */

/** Element at `index`, or undefined when out of range. */
export function at<T>(items: readonly T[], index: number): T | undefined {
  return items[index];
}

/** First element, or undefined when empty. */
export function first<T>(items: readonly T[]): T | undefined {
  return items[0];
}

/** Last element, or undefined when empty. */
export function last<T>(items: readonly T[]): T | undefined {
  return items[items.length - 1];
}

/** Value for `key`, or undefined when the key is absent. */
export function lookup<V>(
  record: Record<string, V>,
  key: string
): V | undefined {
  return record[key];
}
