import type { PersonalContext, PlanBanditContext } from "@/shared/api";
import type { LearnedUnit } from "@/shared/domain";
import { DAY_MS, median, normalizeName } from "@/shared/math";

/**
 * What the app remembers from the user's own corrections, kept on
 * the device: dishes they renamed, their usual portion of a food, and how big
 * their katori, bowl, ladle and glass really are. Pure functions
 * over the stored shape; lib/food/personal.ts persists it.
 */
export type PlanOutcome = "eaten" | "skipped" | "swappedOut" | "swappedIn";

const PLAN_OUTCOME_DELTA: Record<PlanOutcome, number> = {
  swappedOut: -0.35,
  skipped: -0.25,
  eaten: 0.2,
  swappedIn: 0.25,
};

export type FoodMemory = {
  /** Lowercased recognized name → the name the user picked, with when. */
  renames: Record<string, { to: string; at: number }>;
  /** Lowercased food name (as logged) → the user's last amount, with when. */
  portions: Record<string, { grams: number; at: number }>;
  /**
   * Gram edits of items measured in a standard vessel: their grams ÷ the
   * standard size's grams, newest last, one per meal item.
   */
  units: Partial<Record<LearnedUnit, { itemId: string; ratio: number; at: number }[]>>;
  /**
   * Learned food preference weights in [-1, 1] from plan logs and swaps.
   */
  preferences?: Record<string, { score: number; at: number }>;
  /** Exposure counts (`N_m`) for UCB variety scoring. */
  exposures?: Record<string, number>;
  /** Last eaten/planned timestamp for 14-21 day cross-week recency cooldown. */
  recentDishes?: Record<string, number>;
  /** Pinned Autopilot Staples that bypass cross-week recency cooldowns. */
  autopilotStaples?: string[];
  /** Swap/skip streaks per food/dish; >= 2 triggers automatic 30-day boredom cooldown. */
  swapSkipStreaks?: Record<string, { count: number; lastAt: number }>;
  /** Automatic 30-day silent boredom cooldown expiration epoch ms per dish/food. */
  boredomCooldowns?: Record<string, number>;
  /** Flavor/texture tags down-weighted when boredom triggers. */
  boredomTags?: Record<string, { score: number; at: number }>;
};

const MAX_RENAMES = 100;
export const MAX_PORTIONS = 200;
const MAX_PREFERENCES = 200;
/** Corrections of a vessel before its size moves off the standard. */
const MIN_UNIT_CORRECTIONS = 3;
/** The newest corrections of a vessel that count. */
export const MAX_UNIT_CORRECTIONS = 15;
/** A learned vessel stays within this factor of the standard size. */
const MIN_UNIT_SCALE = 0.5;
const MAX_UNIT_SCALE = 2;
/** An edit this far off isn't about the vessel (a different food, a typo). */
const MIN_RATIO = 0.25;
const MAX_RATIO = 4;

const BOREDOM_COOLDOWN_DAYS = 30;
const RECENCY_COOLDOWN_DAYS = 21;

export function emptyFoodMemory(): FoodMemory {
  return {
    renames: {},
    portions: {},
    units: {},
    preferences: {},
    exposures: {},
    recentDishes: {},
    autopilotStaples: [],
    swapSkipStreaks: {},
    boredomCooldowns: {},
    boredomTags: {},
  };
}

/** Keeps the newest `max` entries. */
function capped<T extends { at: number }>(entries: Record<string, T>, max: number): Record<string, T> {
  const list = Object.entries(entries);
  if (list.length <= max) return entries;
  return Object.fromEntries(list.sort((a, b) => b[1].at - a[1].at).slice(0, max));
}

/**
 * Remembers that the user calls `from` by `to`. Undoing an earlier rename
 * (A → B, then B back to A) forgets it instead of adding B → A.
 */
export function withRename(memory: FoodMemory, from: string, to: string, now: number): FoodMemory {
  const fromKey = normalizeName(from);
  const toKey = normalizeName(to);
  if (!fromKey || !toKey || fromKey === toKey) return memory;
  const { [fromKey]: _old, ...rest } = memory.renames;
  if (Object.hasOwn(rest, toKey) && normalizeName(rest[toKey].to) === fromKey) {
    const { [toKey]: _undone, ...others } = rest;
    return { ...memory, renames: others };
  }
  return { ...memory, renames: capped({ ...rest, [fromKey]: { to: to.trim(), at: now } }, MAX_RENAMES) };
}

/** Remembers the user's usual amount of a food. */
export function withPortion(memory: FoodMemory, name: string, grams: number, now: number): FoodMemory {
  const k = normalizeName(name);
  if (!k || !Number.isFinite(grams) || grams <= 0 || grams > 1500) return memory;
  return { ...memory, portions: capped({ ...memory.portions, [k]: { grams: Math.round(grams), at: now } }, MAX_PORTIONS) };
}

/**
 * The user set the grams of an item measured in a standard vessel: their
 * grams ÷ the standard grams is one reading of that vessel's size. A second
 * edit of the same item replaces its first.
 */
export function withUnitCorrection(
  memory: FoodMemory,
  correction: { unit: LearnedUnit; itemId: string; grams: number; standardGrams: number },
  now: number,
): FoodMemory {
  const { unit, itemId, grams, standardGrams } = correction;
  if (!(standardGrams > 0) || !Number.isFinite(grams)) return memory;
  const ratio = grams / standardGrams;
  if (ratio < MIN_RATIO || ratio > MAX_RATIO) return memory;
  const kept = (memory.units[unit] ?? []).filter((c) => c.itemId !== itemId);
  const next = [...kept, { itemId, ratio, at: now }].slice(-MAX_UNIT_CORRECTIONS);
  return { ...memory, units: { ...memory.units, [unit]: next } };
}

/** Each vessel's learned size against the standard, once there are enough corrections. */
export function unitScale(memory: FoodMemory): NonNullable<PersonalContext["unitScale"]> {
  const scale: NonNullable<PersonalContext["unitScale"]> = {};
  for (const [unit, corrections] of Object.entries(memory.units) as [LearnedUnit, { ratio: number }[]][]) {
    if (corrections.length < MIN_UNIT_CORRECTIONS) continue;
    const value = Math.min(MAX_UNIT_SCALE, Math.max(MIN_UNIT_SCALE, median(corrections.map((c) => c.ratio))));
    scale[unit] = Math.round(value * 100) / 100;
  }
  return scale;
}

/** Records an eat, skip or swap outcome for plan foods and updates Layers 3/4 variety state. */
export function withPlanOutcomes(
  memory: FoodMemory,
  foodNames: readonly string[],
  outcome: PlanOutcome,
  now: number,
  tags: readonly string[] = [],
): FoodMemory {
  const delta = PLAN_OUTCOME_DELTA[outcome];
  const next = new Map(Object.entries(memory.preferences ?? {}));
  const nextExposures = new Map<string, number>(Object.entries(memory.exposures ?? {}));
  const nextRecent = new Map<string, number>(Object.entries(memory.recentDishes ?? {}));
  const nextStreaks = new Map<string, { count: number; lastAt: number }>(Object.entries(memory.swapSkipStreaks ?? {}));
  const nextCooldowns = new Map<string, number>(Object.entries(memory.boredomCooldowns ?? {}));
  const nextTags = new Map<string, { score: number; at: number }>(Object.entries(memory.boredomTags ?? {}));

  let changed = false;
  const uniqueNames = [...new Set(foodNames.map(normalizeName).filter(Boolean))];
  const uniqueTags = [...new Set(tags.map(normalizeName).filter(Boolean))];

  for (const rawName of uniqueNames) {
    const prev = next.get(rawName)?.score ?? 0;
    const clamped = Math.round(Math.max(-1, Math.min(1, prev + delta)) * 100) / 100;
    if (clamped === 0) {
      next.delete(rawName);
    } else {
      next.set(rawName, { score: clamped, at: now });
    }

    if (outcome === "eaten" || outcome === "swappedIn") {
      nextExposures.set(rawName, (nextExposures.get(rawName) ?? 0) + 1);
      nextRecent.set(rawName, now);
      nextStreaks.delete(rawName);
      nextCooldowns.delete(rawName);
    } else {
      const prevStreak = nextStreaks.get(rawName);
      const count = (prevStreak?.count ?? 0) + 1;
      nextStreaks.set(rawName, { count, lastAt: now });
      if (count >= 2) {
        nextCooldowns.set(rawName, now + BOREDOM_COOLDOWN_DAYS * DAY_MS);
        for (const tag of uniqueTags) {
          const prevTagScore = nextTags.get(tag)?.score ?? 0;
          nextTags.set(tag, { score: Math.max(-1, Math.round((prevTagScore - 0.3) * 100) / 100), at: now });
        }
      }
    }
    changed = true;
  }
  if (!changed) return memory;
  return {
    ...memory,
    preferences: capped(Object.fromEntries(next), MAX_PREFERENCES),
    exposures: Object.fromEntries(nextExposures),
    recentDishes: Object.fromEntries(nextRecent),
    swapSkipStreaks: Object.fromEntries(nextStreaks),
    boredomCooldowns: Object.fromEntries(nextCooldowns),
    boredomTags: Object.fromEntries(nextTags),
  };
}

/** Reverts a previously recorded plan outcome (e.g. when tapping Undo on an eaten meal). */
export function withoutPlanOutcome(
  memory: FoodMemory,
  foodNames: readonly string[],
  outcome: PlanOutcome,
  recordedAt?: number,
): FoodMemory {
  const delta = PLAN_OUTCOME_DELTA[outcome];
  const nextPrefs = new Map(Object.entries(memory.preferences ?? {}));
  const nextExposures = new Map<string, number>(Object.entries(memory.exposures ?? {}));
  const nextRecent = new Map<string, number>(Object.entries(memory.recentDishes ?? {}));
  const uniqueNames = [...new Set(foodNames.map(normalizeName).filter(Boolean))];
  if (uniqueNames.length === 0) return memory;

  for (const rawName of uniqueNames) {
    const existing = nextPrefs.get(rawName);
    if (existing) {
      const reverted = Math.round(Math.max(-1, Math.min(1, existing.score - delta)) * 100) / 100;
      if (reverted === 0) nextPrefs.delete(rawName);
      else nextPrefs.set(rawName, { score: reverted, at: existing.at });
    }
    if (outcome === "eaten" || outcome === "swappedIn") {
      const prevCount = nextExposures.get(rawName) ?? 0;
      const nextCount = prevCount - 1;
      if (nextCount <= 0) {
        nextExposures.delete(rawName);
        nextRecent.delete(rawName);
      } else {
        nextExposures.set(rawName, nextCount);
        if (recordedAt !== undefined && nextRecent.get(rawName) === recordedAt) {
          nextRecent.delete(rawName);
        }
      }
    }
  }
  return {
    ...memory,
    preferences: Object.fromEntries(nextPrefs),
    exposures: Object.fromEntries(nextExposures),
    recentDishes: Object.fromEntries(nextRecent),
  };
}

/** Toggles pinning a dish/food as an Autopilot Staple bypassing recency cooldowns. */
export function withToggleAutopilotStaple(memory: FoodMemory, foodName: string): FoodMemory {
  const k = normalizeName(foodName);
  if (!k) return memory;
  const existing = memory.autopilotStaples ?? [];
  const next = existing.includes(k) ? existing.filter((x) => x !== k) : [...existing, k];
  return { ...memory, autopilotStaples: next };
}

/** Builds `PlanBanditContext` from on-device memory for UCB/recency/boredom scoring. */
export function buildBanditContext(
  memory: FoodMemory,
  now: number,
  newThisWeekFoods: readonly string[] = [],
): PlanBanditContext | undefined {
  const ucbCounts: Record<string, number> = {};
  let totalExposures = 0;
  for (const [name, count] of Object.entries(memory.exposures ?? {})) {
    const k = normalizeName(name);
    if (k && count > 0) {
      ucbCounts[k] = count;
      totalExposures += count;
    }
  }
  const recentDaysAgo: Record<string, number> = {};
  for (const [name, at] of Object.entries(memory.recentDishes ?? {})) {
    const days = Math.floor((now - at) / DAY_MS);
    if (days >= 0 && days <= RECENCY_COOLDOWN_DAYS) recentDaysAgo[normalizeName(name)] = days;
  }
  const boredomCooldowns = Object.entries(memory.boredomCooldowns ?? {})
    .filter(([, until]) => until > now)
    .map(([name]) => normalizeName(name));
  const suppressedTags: Record<string, number> = {};
  for (const [tag, entry] of Object.entries(memory.boredomTags ?? {})) {
    if (now - entry.at <= BOREDOM_COOLDOWN_DAYS * DAY_MS && entry.score < 0) {
      suppressedTags[normalizeName(tag)] = entry.score;
    }
  }
  const autopilotStaples = (memory.autopilotStaples ?? []).map(normalizeName).filter(Boolean);
  const newFoods = newThisWeekFoods.map(normalizeName).filter(Boolean);
  const ctx: PlanBanditContext = {
    ...(totalExposures > 0 ? { ucbCounts, totalExposures } : {}),
    ...(Object.keys(recentDaysAgo).length > 0 ? { recentDaysAgo } : {}),
    ...(autopilotStaples.length > 0 ? { autopilotStaples } : {}),
    ...(boredomCooldowns.length > 0 ? { boredomCooldowns } : {}),
    ...(Object.keys(suppressedTags).length > 0 ? { suppressedTags } : {}),
    ...(newFoods.length > 0 ? { newThisWeekFoods: newFoods } : {}),
  };
  return Object.keys(ctx).length > 0 ? ctx : undefined;
}

/**
 * Combines learned plan preferences with off-plan logged food frequencies into
 * clamped [-1, 1] weights for `MealPlanRequest.foodPreferences`.
 */
export function foodPreferencesFromHistory(
  memory: FoodMemory,
  offPlanCounts: ReadonlyMap<string, number> = new Map(),
): Record<string, number> {
  const scores: Record<string, number> = {};
  for (const [name, entry] of Object.entries(memory.preferences ?? {})) {
    const k = normalizeName(name);
    if (k && Number.isFinite(entry.score) && entry.score !== 0) scores[k] = entry.score;
  }
  for (const [name, count] of offPlanCounts) {
    if (!Number.isFinite(count) || count < 2) continue;
    const k = normalizeName(name);
    if (!k) continue;
    const logBoost = Math.min(0.6, (count - 1) * 0.15);
    const merged = Math.round(Math.max(-1, Math.min(1, (scores[k] ?? 0) + logBoost)) * 100) / 100;
    if (merged !== 0) scores[k] = merged;
  }
  return scores;
}

/** The memory as sent to the server with an analysis. */
export function memoryContext(memory: FoodMemory): Pick<PersonalContext, "renames" | "portions" | "unitScale"> {
  const renames = Object.fromEntries(Object.entries(memory.renames).map(([from, { to }]) => [from, to]));
  const portions = Object.fromEntries(Object.entries(memory.portions).map(([name, { grams }]) => [name, grams]));
  const scale = unitScale(memory);
  return {
    ...(Object.keys(renames).length > 0 ? { renames } : {}),
    ...(Object.keys(portions).length > 0 ? { portions } : {}),
    ...(Object.keys(scale).length > 0 ? { unitScale: scale } : {}),
  };
}
