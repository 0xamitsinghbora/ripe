import { useMemo, useState } from "react";
import { trackEvent } from "@/lib/analytics";
import { getBatchPrepTimeline } from "@/lib/api/client";
import { isAuthRequiredError } from "@/lib/auth/authHelpers";
import { openAuthSheet } from "@/lib/auth/authModalBus";
import { useProfile } from "@/lib/db/hooks";
import { getPaywallGateReason } from "@/lib/pricing/entitlementStore";
import type { BatchPrepRequest, BatchPrepTimeline } from "@/shared/api";
import type { DietPlan } from "@/shared/plans";
import { batchPrepClientKey, extractWeeklyCookedMeals } from "./batchPrep";
import { readCachedBatchPrep, writeCachedBatchPrep } from "./batchPrepStore";

type BatchError = { message: string; needsPro: boolean };

/** The one cooking session that covers the week's main dishes, once it's been made. */
export default function useBatchPrep(plan: DietPlan) {
  const { data } = useProfile();
  const appliances = data?.kitchenAppliances;
  const { request, key } = useMemo(() => {
    const meals = extractWeeklyCookedMeals(plan);
    if (meals.length === 0) return { request: null, key: "" };
    const next: BatchPrepRequest = {
      meals,
      dietaryPreference: plan.dietaryPreference ?? "none",
      ...(appliances?.length ? { appliances } : {}),
    };
    return { request: next, key: batchPrepClientKey(next) };
  }, [plan, appliances]);
  const stored = useMemo(() => (key ? readCachedBatchPrep(key) : null), [key]);
  const [made, setMade] = useState<{ key: string; timeline: BatchPrepTimeline } | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<BatchError | null>(null);

  const build = async () => {
    if (!request || isLoading) return;
    setIsLoading(true);
    setError(null);
    try {
      const timeline = await getBatchPrepTimeline(request);
      writeCachedBatchPrep(key, timeline);
      setMade({ key, timeline });
      trackEvent("batch_prep_generated", { meal_count: request.meals.length, total_minutes: timeline.totalMinutes });
    } catch (cause) {
      setError(batchError(cause));
    }
    setIsLoading(false);
  };

  return { canBuild: request !== null, key, timeline: made?.key === key ? made.timeline : stored, isLoading, error, build };
}

function batchError(cause: unknown): BatchError {
  if (isAuthRequiredError(cause)) {
    openAuthSheet({ reason: "Sign in to plan your Sunday prep." });
    return { message: "Sign in to plan your Sunday prep.", needsPro: false };
  }
  return getPaywallGateReason(cause)
    ? { message: "Sunday prep comes with Ripe Pro.", needsPro: true }
    : { message: "Couldn't plan your Sunday prep. Check your connection and try again.", needsPro: false };
}
