/**
 * Manifest mapping every `.maestro/audit/*.yaml` checkpoint flow to the
 * `app/` routes it exercises and any prerequisite flows it depends on.
 */

export type FlowGroup =
  | "onboarding"
  | "today"
  | "add"
  | "product"
  | "home"
  | "meal"
  | "mealPlan"
  | "workout"
  | "coach"
  | "settings";

export type FlowDefinition = {
  /** Filename stem under `.maestro/audit/` (without `.yaml`). */
  id: string;
  group: FlowGroup;
  requiresOnboarded: boolean;
  /** Earlier audit flows that must run first to seed state (e.g. a logged meal or plan). */
  dependsOn: string[];
  /** `app/` route files covered by this flow. */
  routes: string[];
};

export const GLOBAL_TRIGGER_PREFIXES = [
  "app/_layout.tsx",
  "app/index.tsx",
  "app/app/_layout.tsx",
  "app/app/index.tsx",
  "app/app/(tabs)/_layout.tsx",
  "components/RootLayoutProvider.tsx",
  "components/tabs/",
  "components/ui/",
  "components/errors/",
  "lib/ui/",
  "context/ThemeContext.tsx",
  "app.config.ts",
  "package.json",
  // Fonts and images render on every screen; subflows are shared by most flows.
  "assets/",
  ".maestro/subflows/",
  "scripts/e2e/",
  ".github/workflows/e2e-ui-matrix.yml",
];

export const FLOW_MANIFEST: FlowDefinition[] = [
  {
    id: "01-onboarding-welcome",
    group: "onboarding",
    requiresOnboarded: false,
    dependsOn: [],
    routes: ["app/onboarding/index.tsx", "app/onboarding/_layout.tsx"],
  },
  {
    id: "02-onboarding-basics",
    group: "onboarding",
    requiresOnboarded: false,
    dependsOn: ["01-onboarding-welcome"],
    routes: ["app/onboarding/index.tsx"],
  },
  {
    id: "03-onboarding-goal",
    group: "onboarding",
    requiresOnboarded: false,
    dependsOn: ["01-onboarding-welcome", "02-onboarding-basics"],
    routes: ["app/onboarding/index.tsx"],
  },
  {
    id: "04-onboarding-plan",
    group: "onboarding",
    requiresOnboarded: false,
    dependsOn: ["01-onboarding-welcome", "02-onboarding-basics", "03-onboarding-goal"],
    routes: ["app/onboarding/index.tsx"],
  },
  {
    id: "10-tab-today",
    group: "today",
    requiresOnboarded: true,
    dependsOn: [],
    routes: ["app/app/(tabs)/index.tsx"],
  },
  {
    id: "11-add-tab-and-weight-modal",
    group: "add",
    requiresOnboarded: true,
    dependsOn: [],
    routes: ["app/app/(tabs)/add.tsx", "app/app/(add)/camera.tsx"],
  },
  {
    id: "12-add-manual-meal",
    group: "add",
    requiresOnboarded: true,
    dependsOn: [],
    routes: ["app/app/(add)/manual-meal.tsx"],
  },
  {
    id: "13-home-nutrients",
    group: "home",
    requiresOnboarded: true,
    dependsOn: ["12-add-manual-meal"],
    routes: ["app/app/(home)/nutrients.tsx"],
  },
  {
    id: "14-home-calories",
    group: "home",
    requiresOnboarded: true,
    dependsOn: ["12-add-manual-meal"],
    routes: ["app/app/(home)/calories.tsx"],
  },
  {
    id: "15-home-protein",
    group: "home",
    requiresOnboarded: true,
    dependsOn: ["12-add-manual-meal"],
    routes: ["app/app/(home)/protein.tsx"],
  },
  {
    id: "16-home-weekly-report",
    group: "home",
    requiresOnboarded: true,
    dependsOn: ["12-add-manual-meal"],
    routes: ["app/app/(home)/weekly-report.tsx"],
  },
  {
    id: "17-meal-detail",
    group: "meal",
    requiresOnboarded: true,
    dependsOn: ["12-add-manual-meal"],
    routes: [
      "app/app/(meal)/meal.tsx",
      "app/app/(meal)/mealNutrients.tsx",
      "app/app/(mealItem)/mealItem.tsx",
      "app/app/(mealItem)/mealItemNutrients.tsx",
    ],
  },
  {
    id: "18-meal-fix",
    group: "meal",
    requiresOnboarded: true,
    dependsOn: ["12-add-manual-meal", "17-meal-detail"],
    routes: ["app/app/(meal)/fix-meal.tsx"],
  },
  {
    id: "20-tab-diet-empty",
    group: "mealPlan",
    requiresOnboarded: true,
    dependsOn: [],
    routes: ["app/app/(tabs)/diet.tsx"],
  },
  {
    id: "21-mealplan-generate-cooking",
    group: "mealPlan",
    requiresOnboarded: true,
    dependsOn: [],
    routes: ["app/app/(mealPlan)/generate.tsx"],
  },
  {
    id: "22-mealplan-generate-finish",
    group: "mealPlan",
    requiresOnboarded: true,
    dependsOn: ["21-mealplan-generate-cooking"],
    routes: [
      "app/app/(mealPlan)/generate.tsx",
      "app/app/(tabs)/diet.tsx",
      "app/app/(mealPlan)/_layout.tsx",
      "app/app/(mealPlan)/index.tsx",
      "app/app/(mealPlan)/recipe.tsx",
    ],
  },
  {
    id: "23-mealplan-nutrition",
    group: "mealPlan",
    requiresOnboarded: true,
    dependsOn: ["21-mealplan-generate-cooking", "22-mealplan-generate-finish"],
    routes: ["app/app/(mealPlan)/nutrition.tsx"],
  },
  {
    id: "24-mealplan-shopping",
    group: "mealPlan",
    requiresOnboarded: true,
    dependsOn: ["21-mealplan-generate-cooking", "22-mealplan-generate-finish"],
    routes: ["app/app/(mealPlan)/shopping.tsx"],
  },
  {
    id: "25-mealplan-prep",
    group: "mealPlan",
    requiresOnboarded: true,
    dependsOn: ["21-mealplan-generate-cooking", "22-mealplan-generate-finish"],
    routes: ["app/app/(mealPlan)/prep.tsx"],
  },
  {
    id: "26-mealplan-craving",
    group: "mealPlan",
    requiresOnboarded: true,
    dependsOn: [],
    routes: ["app/app/(mealPlan)/craving.tsx"],
  },
  {
    id: "30-tab-workout-empty",
    group: "workout",
    requiresOnboarded: true,
    dependsOn: [],
    routes: ["app/app/(tabs)/workout.tsx"],
  },
  {
    id: "31-workout-generate",
    group: "workout",
    requiresOnboarded: true,
    dependsOn: [],
    routes: ["app/app/(workout)/generate.tsx", "app/app/(tabs)/workout.tsx"],
  },
  {
    id: "32-workout-active-modal",
    group: "workout",
    requiresOnboarded: true,
    dependsOn: ["31-workout-generate"],
    routes: ["app/app/(tabs)/workout.tsx", "app/app/(workout)/_layout.tsx"],
  },
  {
    id: "33-workout-voice-log",
    group: "workout",
    requiresOnboarded: true,
    dependsOn: [],
    routes: ["app/app/(workout)/voice-log.tsx"],
  },
  {
    id: "34-workout-bodyweight",
    group: "workout",
    requiresOnboarded: true,
    dependsOn: [],
    routes: ["app/app/(workout)/statistics/bodyweight.tsx"],
  },
  {
    id: "40-coach-modal",
    group: "coach",
    requiresOnboarded: true,
    dependsOn: [],
    routes: ["app/app/(coach)/coach.tsx"],
  },
  {
    id: "41-tab-profile",
    group: "settings",
    requiresOnboarded: true,
    dependsOn: [],
    routes: ["app/app/(tabs)/profile.tsx"],
  },
  {
    id: "42-settings-units",
    group: "settings",
    requiresOnboarded: true,
    dependsOn: [],
    routes: ["app/app/(settings)/_layout.tsx", "app/app/(settings)/units.tsx"],
  },
  {
    id: "43-settings-theme",
    group: "settings",
    requiresOnboarded: true,
    dependsOn: [],
    routes: ["app/app/(settings)/theme.tsx"],
  },
  {
    id: "44-settings-notifications",
    group: "settings",
    requiresOnboarded: true,
    dependsOn: [],
    routes: ["app/app/(settings)/notifications.tsx"],
  },
  {
    id: "45-settings-health",
    group: "settings",
    requiresOnboarded: true,
    dependsOn: [],
    routes: ["app/app/(settings)/health.tsx"],
  },
  {
    id: "46-settings-about",
    group: "settings",
    requiresOnboarded: true,
    dependsOn: [],
    routes: ["app/app/(settings)/about.tsx"],
  },
  {
    id: "47-settings-tape",
    group: "settings",
    requiresOnboarded: true,
    dependsOn: [],
    routes: ["app/app/(settings)/tape.tsx"],
  },
  {
    id: "48-settings-household",
    group: "settings",
    requiresOnboarded: true,
    dependsOn: [],
    routes: ["app/app/(settings)/household.tsx"],
  },
  {
    id: "49-settings-change-goal",
    group: "settings",
    requiresOnboarded: true,
    dependsOn: [],
    routes: [
      "app/app/(settings)/generateMacroTargets.tsx",
      "app/app/(settings)/look.tsx",
      "app/app/(settings)/cycle.tsx",
    ],
  },
  {
    id: "50-add-product",
    group: "product",
    requiresOnboarded: true,
    dependsOn: [],
    routes: ["app/app/(add)/product.tsx"],
  },
];
