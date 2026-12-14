/**
 * Adds `item` to `current`, or removes it if present, keeping the result in
 * `all`'s order so a saved selection doesn't depend on tap order.
 */
export function toggleInOrder<T>(all: readonly T[], current: readonly T[] | undefined, item: T): T[] {
  const set = new Set(current);
  if (set.has(item)) set.delete(item);
  else set.add(item);
  return all.filter((x) => set.has(x));
}
