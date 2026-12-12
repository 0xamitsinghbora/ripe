import { useEffect } from "react";
import * as StoreReview from "expo-store-review";
import { track } from "@/lib/analytics/events";
import { useProfile } from "@/lib/db/hooks";
import { useStreak } from "@/lib/progress/useProgress";
import { storage } from "@/lib/storage/mmkv";
import logError from "@/lib/utils/logError";
import { recordAsk, shouldAskForReview, type ReviewState, type ReviewTrigger } from "./reviewPolicy";

const KEY = "store_review_state";
const GOAL_FRESH_MS = 3 * 24 * 60 * 60 * 1000;

function readState(now: number): ReviewState {
  const raw = storage.getString(KEY);
  if (raw) {
    try {
      return JSON.parse(raw) as ReviewState;
    } catch {
      // Fall through to a fresh state.
    }
  }
  const fresh: ReviewState = { firstSeenAt: now, askCount: 0, used: [] };
  storage.set(KEY, JSON.stringify(fresh));
  return fresh;
}

let asking = false;

/** Asks for a store review if the policy allows it now (see reviewPolicy.ts). */
export async function maybeAskForReview(trigger: ReviewTrigger): Promise<void> {
  const now = Date.now();
  const state = readState(now);
  if (asking || !shouldAskForReview(state, trigger, now)) return;
  asking = true;
  try {
    if (!(await StoreReview.hasAction())) return;
    storage.set(KEY, JSON.stringify(recordAsk(state, trigger, now)));
    track("store_review_requested", { trigger });
    await StoreReview.requestReview();
  } catch (error) {
    logError("Store review request failed", error);
  } finally {
    asking = false;
  }
}

/** On Home: asks after a 7-day logging streak, or just after the user reaches their goal. */
export function useStoreReviewMoments(): void {
  const { current: streakDays, isTodayLogged } = useStreak();
  const goalReachedAt = useProfile().data?.goalReachedAt;

  useEffect(() => {
    if (streakDays >= 7 && isTodayLogged) void maybeAskForReview("streak_7");
  }, [streakDays, isTodayLogged]);

  useEffect(() => {
    if (goalReachedAt !== undefined && Date.now() - goalReachedAt < GOAL_FRESH_MS) void maybeAskForReview("goal_reached");
  }, [goalReachedAt]);
}
