import type { ProfileData } from "@/shared/domain";

/**
 * State an e2e flow can ask for before it starts, so every flow sets up its
 * own data instead of relying on the flow that ran before it.
 */
export const SEED_FIXTURES = [
  "onboarded",
  "meal",
  "meal-plan",
  "workout-plan",
  "away",
  "plateau",
  "milestone",
  "goal-reached",
  "no-consent",
] as const;
export type SeedFixture = (typeof SEED_FIXTURES)[number];

/** Where the seed route goes when no valid `to` is given. */
export const DEFAULT_SEED_TARGET = "/app/(tabs)";

/**
 * Parses `fixtures=onboarded,meal`. Unknown names are an error, so a typo
 * fails the flow instead of quietly seeding less. Every fixture but
 * "onboarded" needs a profile, so it brings "onboarded" with it.
 */
export function parseSeedFixtures(raw: string | undefined): SeedFixture[] {
  const names = (raw ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const unknown = names.filter((n) => !(SEED_FIXTURES as readonly string[]).includes(n));
  if (unknown.length > 0) {
    throw new Error(`Unknown e2e seed fixture(s): ${unknown.join(", ")}`);
  }
  const wanted = new Set(names as SeedFixture[]);
  if (wanted.size > 0) wanted.add("onboarded");
  return SEED_FIXTURES.filter((f) => wanted.has(f));
}

/** Only in-app screens: the seed route must not become an open redirect. */
export function safeSeedTarget(raw: string | undefined): string {
  const to = (raw ?? "").trim();
  if (!to.startsWith("/app/") || to.includes("//") || to.includes("..")) return DEFAULT_SEED_TARGET;
  return to;
}

/** The person the onboarding flow creates: male, 68 kg, steady fat loss. */
export function e2eProfileData(now: number): ProfileData {
  return {
    measurementSystem: "metric",
    sex: "male",
    birthDate: new Date(new Date(now).getFullYear() - 30, 0, 1).getTime(),
    height: 1.75,
    weight: 68,
    activityLevel: "lightly_active",
    dailyMovement: "desk",
    pushups: 1,
    motivations: ["health"],
    resistanceTrainingExperience: "beginner",
    goal: "lose",
    targetWeight: 64,
    weightChangeRate: 0.4,
    phases: [{ plan: "lose", goal: "lose", targetWeight: 64, weeklyRateKg: 0.4, weeks: 10 }],
    weighedAt: now,
    healthConsentAt: now,
  };
}

/** The meal flows look for: a Quick add named "Test Meal" at 450 kcal. */
export const E2E_TEST_MEAL = { name: "Test Meal", calories: 450, protein: 0, carbs: 0, fat: 0 } as const;

/** A breakfast eaten on five days in a row, the last one five days ago. */
export const AWAY_MEAL_DAYS = [9, 8, 7, 6, 5] as const;

/** Two weeks of steady weigh-ins, with normal day-to-day noise. [days ago, kg] */
export const PLATEAU_WEIGH_INS = [
  [21, 68.1], [19, 67.9], [17, 68.2], [15, 67.9], [13, 68.1], [12, 67.8], [10, 68.2], [9, 67.9], [8, 68.1],
  [6, 67.8], [5, 68.2], [3, 68.0], [2, 67.8], [1, 68.1], [0, 68.0],
] as const;

/** Four weeks down to 5% lost, the line crossing it with today's weigh-in. [days ago, kg] */
export const MILESTONE_WEIGH_INS = [
  [27, 71.6], [20, 70.4], [13, 69.4], [6, 68.6], [1, 68.2], [0, 67.0],
] as const;
