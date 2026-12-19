import type { MealType } from "@/shared/domain";

/** A meal saved while offline, waiting to be read by the server. */
export type QueuedTextMeal = {
  mealId: string;
  /** The words to read. Empty for a photo. */
  description: string;
  /** Read the meal's photo instead of words. */
  isPhoto?: true;
  mealType?: MealType;
  calorieOverride?: number;
  queuedAt: number;
  attempts: number;
  lastTriedAt?: number;
};

const MINUTE = 60_000;
/** Waits between tries: 1, 5, 15 minutes, then hourly. */
const BACKOFF_MS = [MINUTE, 5 * MINUTE, 15 * MINUTE, 60 * MINUTE];
/** After this long the entry stops retrying and the meal shows the error to retry by hand. */
export const QUEUE_GIVE_UP_MS = 7 * 24 * 60 * MINUTE;

/**
 * Entries due for another try now, oldest first. `isBackOnline` skips the
 * waits: the reason the last try failed has just gone.
 */
export function dueQueuedMeals(
  queue: readonly QueuedTextMeal[],
  now: number,
  isBackOnline = false,
): QueuedTextMeal[] {
  return queue
    .filter((entry) => {
      if (now - entry.queuedAt >= QUEUE_GIVE_UP_MS) return false;
      if (isBackOnline) return true;
      if (entry.lastTriedAt === undefined || entry.attempts === 0) return true;
      const wait = BACKOFF_MS[Math.min(entry.attempts - 1, BACKOFF_MS.length - 1)];
      return now - entry.lastTriedAt >= wait;
    })
    .sort((a, b) => a.queuedAt - b.queuedAt);
}

/** Entries that have waited too long: the caller marks their meals as failed. */
export function expiredQueuedMeals(queue: readonly QueuedTextMeal[], now: number): QueuedTextMeal[] {
  return queue.filter((entry) => now - entry.queuedAt >= QUEUE_GIVE_UP_MS);
}
