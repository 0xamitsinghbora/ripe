/**
 * When to ask for a store review: only right after something good (a 7-day
 * streak, reaching a goal), and rarely. The stores cap the prompt themselves
 * (iOS: 3 a year), so asking at a bad moment wastes one of few chances.
 * Pure, so the rules are tested apart from storage and the native prompt.
 */

export type ReviewTrigger = "streak_7" | "goal_reached";

export type ReviewState = {
  /** First launch seen with this logic (epoch ms). */
  firstSeenAt: number;
  /** When the prompt was last requested, if ever. */
  lastAskedAt?: number;
  /** How many times it was requested. */
  askCount: number;
  /** Triggers already used: each good moment asks at most once. */
  used: ReviewTrigger[];
};

const DAY_MS = 24 * 60 * 60 * 1000;
export const REVIEW_RULES = { minDaysInstalled: 3, minDaysBetween: 120, maxAsks: 3 } as const;

export function shouldAskForReview(state: ReviewState, trigger: ReviewTrigger, now: number): boolean {
  if (state.used.includes(trigger)) return false;
  if (state.askCount >= REVIEW_RULES.maxAsks) return false;
  if (now - state.firstSeenAt < REVIEW_RULES.minDaysInstalled * DAY_MS) return false;
  if (state.lastAskedAt !== undefined && now - state.lastAskedAt < REVIEW_RULES.minDaysBetween * DAY_MS) return false;
  return true;
}

export function recordAsk(state: ReviewState, trigger: ReviewTrigger, now: number): ReviewState {
  return { ...state, lastAskedAt: now, askCount: state.askCount + 1, used: [...state.used, trigger] };
}
