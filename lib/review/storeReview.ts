import * as StoreReview from "expo-store-review";
import { useFocusEffect } from "expo-router";
import { useCallback } from "react";
import { useProfile } from "@/lib/db/hooks";
import { nextMoment } from "@/lib/home/nextMoment";
import { useStreak } from "@/lib/progress/useProgress";
import { readJson, writeJson } from "@/lib/storage/mmkv";
import { DAY_MS } from "@/shared/math";
import logError from "@/lib/utils/logError";
import { recordAsk, shouldAskForReview, type ReviewState, type ReviewTrigger } from "./reviewPolicy";

const KEY = "store_review_state";
const GOAL_FRESH_MS = 3 * DAY_MS;
/** Today has to stay in view this long first: never over a full-screen moment, or as the app opens. */
const CALM_MS = 3000;

function readState(now: number): ReviewState {
  const existing = readJson<ReviewState | null>(KEY, null);
  if (existing) return existing;
  const fresh: ReviewState = { firstSeenAt: now, askCount: 0, used: [] };
  writeJson(KEY, fresh);
  return fresh;
}

let asking = false;

/** Asks for a store review if the policy allows it now (see reviewPolicy.ts). */
async function maybeAskForReview(trigger: ReviewTrigger): Promise<void> {
  const now = Date.now();
  const state = readState(now);
  if (asking || !shouldAskForReview(state, trigger, now)) return;
  asking = true;
  try {
    if (!(await StoreReview.hasAction())) return;
    writeJson(KEY, recordAsk(state, trigger, now));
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

  useFocusEffect(
    useCallback(() => {
      const timer = setTimeout(() => {
        if (nextMoment()) return;
        if (goalReachedAt !== undefined && Date.now() - goalReachedAt < GOAL_FRESH_MS) void maybeAskForReview("goal_reached");
        else if (streakDays >= 7 && isTodayLogged) void maybeAskForReview("streak_7");
      }, CALM_MS);
      return () => {
        clearTimeout(timer);
      };
    }, [streakDays, isTodayLogged, goalReachedAt]),
  );
}
