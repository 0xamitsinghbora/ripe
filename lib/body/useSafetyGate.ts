import { useProfile } from "@/lib/db/hooks";
import { activeConditions, hidesBodyNumbers, hidesTargets, hidesUpsells, safetyGate, type SafetyGate } from "@/shared/safety";

export type SafetyGateState = {
  gate: SafetyGate | undefined;
  /** No calorie or macro targets, no meal plans, no AI workout plans. */
  hidesTargets: boolean;
  /** No weight, BMI, body fat, charts, body pictures or logged calories. */
  hidesBodyNumbers: boolean;
  /** No paywall or Ripe Pro upsells. */
  hidesUpsells: boolean;
  /** Periods stopped while dieting or training hard (ISS-031). */
  missedPeriods: boolean;
};

/** The saved profile's safety gate (see `shared/safety.ts`). */
export default function useSafetyGate(): SafetyGateState {
  const data = useProfile().data;
  return {
    gate: safetyGate(data),
    hidesTargets: hidesTargets(data),
    hidesBodyNumbers: hidesBodyNumbers(data),
    hidesUpsells: hidesUpsells(data),
    missedPeriods: activeConditions(data).includes("missed_periods"),
  };
}
