import { ApiRequestError } from "@/lib/api/errors";
import type { ProfileData } from "@/shared/domain";
import type { DietPlan } from "@/shared/plans";
import { hidesTargets } from "@/shared/safety";

/**
 * Whether a plan request that failed on the server should be made on the
 * phone instead (ticket 12): the server couldn't be reached or was having
 * trouble, never because it refused (a bad request, or a health answer that
 * gets no plans).
 */
export function plansOnDevice(error: unknown, profile: ProfileData | undefined): boolean {
  return error instanceof ApiRequestError && error.isTransient && !hidesTargets(profile);
}

/**
 * Whether a server-returned plan matches the current `DietPlan.days` shape.
 * Older servers (before `ISS-065`) return `{ meals }` without `days`, which
 * would otherwise crash `generate.tsx` and `DietPlanView.tsx`.
 */
function hasPlanDays(plan: DietPlan | undefined): plan is DietPlan {
  return (
    Array.isArray(plan?.days) &&
    plan.days.length > 0 &&
    plan.days.every((d) => Array.isArray(d.meals))
  );
}

/**
 * Resolves a meal plan from the server when it matches the current `days[]`
 * contract, falling back to the on-device rules engine on transient errors or
 * an older server response. Refuses to plan when `hidesTargets(profile)` holds.
 */
export async function resolveMealPlan(
  profile: ProfileData | undefined,
  fetchServer: () => Promise<DietPlan>,
  makeLocal: () => DietPlan
): Promise<DietPlan> {
  try {
    const plan = await fetchServer();
    if (hidesTargets(profile)) {
      throw new ApiRequestError("forbidden", "Plans are not made for this health answer");
    }
    if (hasPlanDays(plan)) return plan;
    return makeLocal();
  } catch (error) {
    if (!plansOnDevice(error, profile)) throw error;
    return makeLocal();
  }
}
