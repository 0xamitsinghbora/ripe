import type { Profile, Targets } from "@/shared/domain";
import { applyMacroSplit } from "./macroSplit";
import { withCalories } from "./rebalanceMacros";

type Custom = Pick<Profile, "kcalShift" | "macroSplit">;

/** The plan's own targets, whatever the user changed on top. */
export function planTargets(profile: Pick<Profile, "targets" | "suggestedTargets">): Targets {
  return profile.suggestedTargets ?? profile.targets;
}

/**
 * The profile as the plan sees it. The server compares the targets it works
 * out with the ones it is sent: it must not read a user's own number as a
 * plan that needs changing.
 */
export function planProfile(profile: Profile): Profile {
  return profile.suggestedTargets ? { ...profile, targets: profile.suggestedTargets } : profile;
}

/** The plan's targets with the user's changes on top, never under `lowest` kcal. */
export function applyCustomTargets(plan: Targets, custom: Custom, lowest: number): Targets {
  const shifted = custom.kcalShift ? withCalories(plan, Math.max(lowest, plan.calories + custom.kcalShift)) : plan;
  return applyMacroSplit(shifted, custom.macroSplit);
}

/** What to store so `applyCustomTargets(plan, …)` gives `next` again, and follows the plan later. */
export function customFor(plan: Targets, next: Targets): Custom {
  const kcalShift = next.calories - plan.calories;
  const base = kcalShift === 0 ? plan : withCalories(plan, next.calories);
  const isPlanSplit = base.protein === next.protein && base.fat === next.fat;
  return {
    kcalShift: kcalShift === 0 ? undefined : kcalShift,
    macroSplit: isPlanSplit
      ? undefined
      : { protein: (next.protein * 400) / next.calories, fat: (next.fat * 900) / next.calories },
  };
}

/** Whether anything differs from the plan's suggestion. */
export function isCustom(profile: Pick<Profile, "targets" | "suggestedTargets">): boolean {
  const plan = profile.suggestedTargets;
  if (!plan) return false;
  const { targets } = profile;
  return plan.calories !== targets.calories || plan.protein !== targets.protein || plan.fat !== targets.fat;
}
