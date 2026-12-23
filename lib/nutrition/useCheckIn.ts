import { useEffect, useMemo, useRef, useState } from "react";
import { readCachedCheckInRecalibration, readLastCheckInRecalibration, recalibrateCheckIn } from "@/lib/api/client";
import { planProfile } from "./customTargets";
import { isWaterDay } from "@/lib/body/cycle";
import { useCycleLog } from "@/lib/body/cycleStore";
import { useAllMeals, useProfile, useWeighIns } from "@/lib/db/hooks";
import { useVisitTime } from "@/lib/progress/useProgress";
import type { CheckInRecalibrateRequest, CheckInRecalibrateResponse } from "@/shared/api";
import { dayRollover } from "@/shared/domain";
import { DAY_MS, dayOf, maxOf } from "@/shared/math";

const DEFAULT_RESULT: CheckInRecalibrateResponse = {
  calibrationLeft: 0,
  askForWeight: false,
  wantsTape: false,
};

const ASK_AFTER_MS = 600;

/**
 * Fetches and caches the server-authoritative check-in recalibration
 * (EMA trend weight, adaptive TDEE calibration, phase advancement, and
 * adaptation steps). Never runs adaptive TDEE formulas on the phone.
 */
export default function useCheckIn(): CheckInRecalibrateResponse {
  const profile = useProfile();
  const meals = useAllMeals();
  const weighIns = useWeighIns();
  const cycle = useCycleLog();
  const visitedAt = useVisitTime();

  const { request, dayBucket, now } = useMemo<{
    request: CheckInRecalibrateRequest | null;
    dayBucket: number;
    now: number;
  }>(() => {
    let lastLogAt: number | undefined;
    for (const meal of meals) {
      if (lastLogAt === undefined || meal.updatedAt > lastLogAt) lastLogAt = meal.updatedAt;
    }
    const nowTs = maxOf([
      visitedAt,
      ...weighIns.slice(-1).map((w) => Math.min(w.at, visitedAt + DAY_MS)),
      ...(lastLogAt === undefined ? [] : [lastLogAt]),
    ]);
    const rollover = dayRollover(profile.data);
    const bucket = dayOf(nowTs, rollover);
    if (!profile.hasCompletedOnboarding || !profile.data) {
      return { request: null, dayBucket: bucket, now: nowTs };
    }
    const cycleWaterActive =
      profile.data.sex === "female" &&
      profile.data.menopauseStage !== "menopause" &&
      cycle.enabled &&
      cycle.hidesWaterDays !== false &&
      cycle.periods.length > 0;
    const waterFn = cycleWaterActive
      ? (at: number) => isWaterDay(at, cycle.periods, profile.data?.menopauseStage, cycle.usualCycleDays)
      : undefined;

    const mealCutoff = nowTs - 35 * DAY_MS;
    const weighInCutoff = Math.min(profile.data.phaseStartedAt ?? mealCutoff, nowTs - 45 * DAY_MS);

    return {
      dayBucket: bucket,
      now: nowTs,
      request: {
        profile: planProfile(profile),
        weighIns: weighIns
          .filter((w) => w.at >= weighInCutoff)
          .map((w) => ({
            at: w.at,
            kg: w.kg,
            ...(waterFn?.(w.at) ? { isWaterDay: true } : {}),
          })),
        meals: meals
          .filter((m) => m.createdAt >= mealCutoff && !m.estimated)
          .map((m) => ({
            status: m.status,
            createdAt: m.createdAt,
            ...(m.totalMacros ? { totalMacros: { calories: m.totalMacros.calories, protein: m.totalMacros.protein } } : {}),
            ...(m.totalMicros?.fiber !== undefined ? { totalMicros: { fiber: m.totalMicros.fiber } } : {}),
          })),
        ...(cycleWaterActive ? { cycleWaterActive: true } : {}),
        ...(lastLogAt !== undefined ? { lastLogAt } : {}),
      },
    };
  }, [profile, meals, weighIns, cycle, visitedAt]);

  const [state, setState] = useState<CheckInRecalibrateResponse>(() => {
    if (request) {
      const exact = readCachedCheckInRecalibration(request, dayBucket);
      if (exact) return exact;
    }
    return readLastCheckInRecalibration() ?? DEFAULT_RESULT;
  });
  // Tracks the exact request signature we already sent and the targets we applied from the
  // server's own response, so writing `planUpdate`/`adaptationUpdate` back to MMKV doesn't
  // immediately trigger a duplicate POST `/v1/nutrition/recalibrate`.
  const settledSigRef = useRef<string | null>(null);
  const appliedPostRef = useRef<{ dataSig: string; kcal: number; goal: string } | null>(null);
  const dataOnlySig = useMemo(() => {
    if (!request) return null;
    return `${dayBucket}:${request.weighIns?.length ?? 0}:${request.meals?.length ?? 0}:${request.lastLogAt ?? 0}`;
  }, [dayBucket, request]);
  const requestSig = useMemo(() => {
    if (!request || !dataOnlySig) return null;
    return `${dataOnlySig}:${request.profile.targets.calories}:${request.profile.data?.goal ?? ""}:${request.profile.data?.phaseStartedAt ?? 0}`;
  }, [dataOnlySig, request]);

  useEffect(() => {
    if (!request || !requestSig || !dataOnlySig) {
      setState(DEFAULT_RESULT);
      return;
    }
    const exact = readCachedCheckInRecalibration(request, dayBucket);
    if (exact) {
      setState(exact);
      settledSigRef.current = requestSig;
      return;
    }
    if (settledSigRef.current === requestSig) return;
    const applied = appliedPostRef.current;
    if (
      applied?.dataSig === dataOnlySig &&
      applied.kcal === request.profile.targets.calories &&
      applied.goal === (request.profile.data?.goal ?? "")
    ) {
      return;
    }
    let active = true;
    // A short wait: stepping a target up five times is one question, not five.
    const timer = setTimeout(() => {
      settledSigRef.current = requestSig;
      recalibrateCheckIn({ ...request, now }, dayBucket)
        .then((res) => {
          const nextKcal = res.planUpdate?.targets.calories ?? res.adaptationUpdate?.targets.calories;
          const nextGoal = res.planUpdate?.data.goal ?? request.profile.data?.goal ?? "";
          if (nextKcal !== undefined) {
            appliedPostRef.current = { dataSig: dataOnlySig, kcal: nextKcal, goal: nextGoal };
          }
          if (active) setState(res);
        })
        .catch(() => {
          settledSigRef.current = null;
          // Offline / server down: keep last cached server state.
        });
    }, ASK_AFTER_MS);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [dataOnlySig, dayBucket, now, request, requestSig]);

  return state;
}
