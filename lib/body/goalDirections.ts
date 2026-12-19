import type { GoalKey, GoalOption } from "./goals";

export const GOAL_DIRECTIONS = ["lose", "build", "keep"] as const;
export type GoalDirection = (typeof GOAL_DIRECTIONS)[number];

const DIRECTION: Record<GoalKey, GoalDirection> = {
  slim: "lose",
  ultra_lean: "lose",
  toned: "build",
  muscular: "build",
  stay: "keep",
};

const WEIGHT_GOAL = { lose: "lose", gain: "build", maintain: "keep" } as const;

export function directionOf(key: GoalKey): GoalDirection {
  return DIRECTION[key];
}

/** The goal bodies on offer, grouped by what the user wants; a direction with none is left out. */
export function groupGoals(options: readonly GoalOption[]): { direction: GoalDirection; options: GoalOption[] }[] {
  return GOAL_DIRECTIONS.map((direction) => ({
    direction,
    options: options.filter((option) => DIRECTION[option.key] === direction),
  })).filter((group) => group.options.length > 0);
}

/** The option behind the saved goal. An untouched recommendation has no key, so the body decides, then the way the weight goes. */
export function currentGoal(
  options: readonly GoalOption[],
  data: {
    goal?: "lose" | "gain" | "maintain";
    goalOption?: GoalKey;
    goalBodyFat?: number;
    goalExtraMuscle?: number;
    goalReachedAt?: number;
  },
): GoalOption | undefined {
  if (data.goalReachedAt !== undefined) return options.find((o) => o.key === "stay");
  return (
    options.find((o) => o.key === data.goalOption) ??
    options.find((o) => o.bodyFat === data.goalBodyFat && o.extraMuscle === data.goalExtraMuscle) ??
    options.find((o) => data.goal !== undefined && DIRECTION[o.key] === WEIGHT_GOAL[data.goal])
  );
}
