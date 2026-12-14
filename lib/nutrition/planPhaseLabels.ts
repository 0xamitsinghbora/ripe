import type { PlanPhase } from "@/shared/domain";

/** What each stretch of the plan is called on screen. */
export const PLAN_PHASE_LABELS: Record<PlanPhase, string> = {
  lose: "Lose fat",
  maintain: "Stay as you are",
  gain: "Build muscle",
  recomp: "Lose fat, build muscle",
};
