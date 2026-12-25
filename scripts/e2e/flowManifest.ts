/**
 * Manifest mapping every `.maestro/audit/*.yaml` checkpoint flow to the
 * `app/` routes it exercises. Flows are independent: each starts from a
 * clean install and seeds what it needs (.maestro/subflows/seed.yaml), so
 * any subset can run in any order.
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
  | "settings"
  | "skin";

export type FlowDefinition = {
  /** Filename stem under `.maestro/audit/` (without `.yaml`). */
  id: string;
  group: FlowGroup;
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
  // The seed route every flow starts through.
  "app/e2e/",
  "lib/e2e/",
  "scripts/e2e/",
  ".github/workflows/e2e-ui-matrix.yml",
];

export const FLOW_MANIFEST: FlowDefinition[] = [
  {
    id: "01-onboarding-welcome",
    group: "onboarding",
    routes: ["app/onboarding/index.tsx", "app/onboarding/_layout.tsx"],
  },
  {
    id: "02-onboarding-basics",
    group: "onboarding",
    routes: ["app/onboarding/index.tsx"],
  },
  {
    id: "03-onboarding-goal",
    group: "onboarding",
    routes: ["app/onboarding/index.tsx"],
  },
  {
    id: "04-onboarding-plan",
    group: "onboarding",
    routes: ["app/onboarding/index.tsx"],
  },
  {
    id: "05-onboarding-finish",
    group: "onboarding",
    routes: ["app/onboarding/index.tsx", "app/onboarding/_layout.tsx"],
  },
  {
    id: "10-tab-today",
    group: "today",
    routes: ["app/app/(tabs)/index.tsx"],
  },
  {
    id: "11-add-camera",
    group: "add",
    routes: ["app/app/(add)/camera.tsx"],
  },
  {
    id: "12-add-manual-meal",
    group: "add",
    routes: ["app/app/(add)/manual-meal.tsx"],
  },
  {
    id: "13-home-nutrients",
    group: "home",
    routes: ["app/app/(home)/nutrients.tsx"],
  },
  {
    id: "14-home-calories",
    group: "home",
    routes: ["app/app/(home)/calories.tsx"],
  },
  {
    id: "15-home-protein",
    group: "home",
    routes: ["app/app/(home)/protein.tsx"],
  },
  {
    id: "16-home-weekly-report",
    group: "home",
    routes: ["app/app/(home)/weekly-report.tsx"],
  },
  {
    id: "17-meal-detail",
    group: "meal",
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
    routes: ["app/app/(meal)/fix-meal.tsx"],
  },
  {
    id: "20-tab-diet-empty",
    group: "mealPlan",
    routes: ["app/app/(tabs)/diet.tsx"],
  },
  {
    id: "21-mealplan-generate-cooking",
    group: "mealPlan",
    routes: ["app/app/(mealPlan)/generate.tsx"],
  },
  {
    id: "22-mealplan-generate-finish",
    group: "mealPlan",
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
    routes: ["app/app/(mealPlan)/nutrition.tsx"],
  },
  {
    id: "24-mealplan-shopping",
    group: "mealPlan",
    routes: ["app/app/(mealPlan)/shopping.tsx"],
  },
  {
    id: "25-mealplan-prep",
    group: "mealPlan",
    routes: ["app/app/(mealPlan)/prep.tsx"],
  },
  {
    id: "26-mealplan-craving",
    group: "mealPlan",
    routes: ["app/app/(mealPlan)/craving.tsx"],
  },
  {
    id: "30-tab-workout-empty",
    group: "workout",
    routes: ["app/app/(tabs)/workout.tsx"],
  },
  {
    id: "31-workout-generate",
    group: "workout",
    routes: ["app/app/(workout)/generate.tsx", "app/app/(tabs)/workout.tsx"],
  },
  {
    id: "32-workout-active-modal",
    group: "workout",
    routes: ["app/app/(tabs)/workout.tsx", "app/app/(workout)/preview.tsx", "app/app/(workout)/_layout.tsx"],
  },
  {
    id: "33-workout-voice-log",
    group: "workout",
    routes: ["app/app/(workout)/voice-log.tsx"],
  },
  {
    id: "34-workout-bodyweight",
    group: "workout",
    routes: ["app/app/(workout)/statistics/bodyweight.tsx"],
  },
  {
    id: "40-coach-modal",
    group: "coach",
    routes: ["app/app/(coach)/coach.tsx"],
  },
  {
    id: "41-tab-profile",
    group: "settings",
    routes: ["app/app/(tabs)/profile.tsx"],
  },
  {
    id: "42-settings-units",
    group: "settings",
    routes: ["app/app/(settings)/_layout.tsx", "app/app/(settings)/units.tsx"],
  },
  {
    id: "43-settings-theme",
    group: "settings",
    routes: ["app/app/(settings)/theme.tsx"],
  },
  {
    id: "44-settings-notifications",
    group: "settings",
    routes: ["app/app/(settings)/notifications.tsx"],
  },
  {
    id: "45-settings-health",
    group: "settings",
    routes: ["app/app/(settings)/health.tsx"],
  },
  {
    id: "46-settings-about",
    group: "settings",
    routes: ["app/app/(settings)/about.tsx"],
  },
  {
    id: "47-settings-tape",
    group: "settings",
    routes: ["app/app/(settings)/tape.tsx"],
  },
  {
    id: "48-settings-household",
    group: "settings",
    routes: ["app/app/(settings)/household.tsx"],
  },
  {
    id: "49-settings-change-goal",
    group: "settings",
    routes: [
      "app/app/(settings)/generateMacroTargets.tsx",
      "app/app/(settings)/look.tsx",
      "app/app/(settings)/cycle.tsx",
    ],
  },
  {
    id: "50-add-product",
    group: "product",
    routes: ["app/app/(add)/product.tsx"],
  },
  {
    id: "51-settings-pro",
    group: "settings",
    routes: ["app/app/(settings)/pro.tsx"],
  },
  {
    id: "52-auth-sheet",
    group: "settings",
    routes: ["app/app/(settings)/account.tsx"],
  },
  {
    id: "53-settings-family",
    group: "settings",
    routes: ["app/app/(settings)/family.tsx"],
  },
  {
    id: "54-mealplan-family-prep",
    group: "mealPlan",
    routes: ["app/app/(mealPlan)/family-prep.tsx"],
  },
  {
    id: "55-home-photos",
    group: "home",
    routes: ["app/app/(home)/photos.tsx"],
  },
  {
    id: "56-capture-bar",
    group: "home",
    routes: ["app/app/(tabs)/index.tsx", "app/app/(workout)/voice-log.tsx"],
  },
  {
    id: "57-home-progress",
    group: "home",
    routes: ["app/app/(home)/progress.tsx"],
  },
  {
    id: "58-mealplan-import",
    group: "mealPlan",
    routes: ["app/app/(mealPlan)/import.tsx"],
  },
  {
    id: "59-workout-preview",
    group: "workout",
    routes: ["app/app/(workout)/preview.tsx"],
  },
  {
    id: "60-workout-history",
    group: "workout",
    routes: ["app/app/(workout)/history.tsx"],
  },
  {
    id: "61-workout-session",
    group: "workout",
    routes: ["app/app/(workout)/session.tsx"],
  },
  {
    id: "62-settings-targets",
    group: "settings",
    routes: ["app/app/(settings)/targets.tsx"],
  },
  {
    id: "63-settings-goal",
    group: "settings",
    routes: ["app/app/(settings)/goal.tsx"],
  },
  {
    id: "64-settings-delete-account",
    group: "settings",
    routes: ["app/app/(settings)/account.tsx", "app/app/(settings)/delete-account.tsx"],
  },
  {
    id: "65-future-self",
    group: "home",
    routes: ["app/app/(home)/future-self.tsx"],
  },
  {
    id: "66-milestone",
    group: "home",
    routes: ["app/app/(home)/milestone.tsx"],
  },
  {
    id: "67-coming-back",
    group: "home",
    routes: ["app/app/(home)/coming-back.tsx"],
  },
  {
    id: "68-pause-plan",
    group: "settings",
    routes: ["app/app/(settings)/pause.tsx"],
  },
  {
    id: "69-goal-reached",
    group: "home",
    routes: ["app/app/(home)/goal-reached.tsx"],
  },
  {
    id: "70-menu-scan",
    group: "home",
    routes: ["app/app/(add)/menu.tsx"],
  },
  {
    id: "71-plateau",
    group: "home",
    routes: ["app/app/(home)/progress.tsx"],
  },
  {
    id: "72-swipe-delete",
    group: "home",
    routes: ["app/app/(tabs)/index.tsx"],
  },
  {
    id: "74-settings-skin",
    group: "settings",
    routes: ["app/app/(skin)/index.tsx"],
  },
  {
    id: "75-onboarding-skin-skip",
    group: "onboarding",
    routes: ["components/onboarding/steps/basics/OnboardingSkin.tsx", "components/onboarding/planSteps.tsx"],
  },
  {
    id: "76-skin-ingredient-scan",
    group: "skin",
    routes: ["app/app/(skin)/scan.tsx"],
  },
  {
    id: "77-skin-check-in",
    group: "skin",
    routes: ["app/app/(skin)/check-in.tsx"],
  },
  {
    id: "78-skin-routine-tracker",
    group: "skin",
    routes: ["app/app/(skin)/index.tsx", "components/skin/SkinRoutineCard.tsx", "components/skin/SkinReactionSheet.tsx"],
  },
  {
    id: "79-share-intake",
    group: "home",
    routes: ["app/app/(share)/intake.tsx"],
  },
  {
    id: "80-workout-import",
    group: "workout",
    routes: ["app/app/(workout)/import.tsx"],
  },
  {
    id: "81-home-weekly-summary",
    group: "home",
    routes: ["app/app/(home)/weekly-summary.tsx"],
  },
  {
    id: "82-settings-health-markers",
    group: "settings",
    routes: ["app/app/(settings)/health-markers.tsx"],
  },
];
