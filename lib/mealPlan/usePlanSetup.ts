import { useRouter } from "expo-router";
import { useState } from "react";
import { trackEvent } from "@/lib/analytics";
import { parsePlanConstraints } from "@/lib/api/client";
import { handleAuthRequiredError } from "@/lib/auth/authModalBus";
import { useMealPlan, useProfile } from "@/lib/db/hooks";
import { saveActiveMealPlan } from "@/lib/db/repositories/mealPlanRepository";
import { updateProfileData } from "@/lib/db/repositories/profileRepository";
import { updateNotificationSettings, useNotificationSettings } from "@/lib/notifications/notifications";
import { runPlanGeneration } from "@/lib/plans/planGeneration";
import { haptic } from "@/lib/ui/haptics";
import { getUserLocaleInfo } from "@/lib/units/localization";
import { DEFAULT_KITCHEN_APPLIANCES, type IndianRegion, type ProfileData } from "@/shared/domain";
import { parsePlanConstraintNote } from "@/shared/planning";
import type { DietaryPreference } from "@/shared/plans";
import { idealMealsPerDay, resolveMealsPerDay } from "@/shared/plans/idealMealsPerDay";
import { generatePersonalizedMealPlan } from "./generateMealPlan";
import {
  canSkipBreakfast,
  mealPatternOf,
  mergeAllergies,
  nearestBreakfastHour,
  parsePrices,
  settingsOfPattern,
  typedPrices,
  withProtein,
  type MealPattern,
} from "./planSetup";

const TIERS = ["budget", "moderate", "premium"];
const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6];

/** The answers of plan setup, filled in from the profile, as they are while being changed. */
export type PlanAnswers = {
  pattern: MealPattern;
  /** An hour, "skip", or undefined while the reminder is left as it was. */
  breakfast: number | "skip" | undefined;
  diet: DietaryPreference | undefined;
  region: IndianRegion | "all";
  allergies: string[];
  typedAllergies: string;
  dislikes: string[];
  meatDays: number[] | undefined;
  cookingMinutes: NonNullable<ProfileData["cookingMinutes"]>;
  mealCooks: NonNullable<ProfileData["mealCooks"]>;
  leftovers: boolean;
  appliances: NonNullable<ProfileData["kitchenAppliances"]>;
  pantry: NonNullable<ProfileData["pantryStaples"]>;
  /** A tier, or "own" for a typed amount. */
  budget: string;
  ownBudget: string;
  cityTier: NonNullable<ProfileData["cityTier"]>;
  prices: ReturnType<typeof typedPrices>;
  weekendBanking: boolean;
  /** Set when the user lowers protein to fit the budget. */
  protein: number | undefined;
};

/** Everything behind FD-02 to FD-05: the answers, and starting the plan with them. */
export default function usePlanSetup() {
  const router = useRouter();
  const { data, targets } = useProfile();
  const currentPlan = useMealPlan();
  const reminders = useNotificationSettings();
  const locale = getUserLocaleInfo();
  const india = { india: locale.isIndianRegion };
  const idealMeals = idealMealsPerDay(targets.calories, data?.goal, india);

  const [answers, setAnswers] = useState<PlanAnswers>(() => {
    const savedBudget = data?.monthlyBudget ?? "moderate";
    const isTier = TIERS.includes(savedBudget);
    return {
      pattern: mealPatternOf(resolveMealsPerDay(data?.mealsPerDay, targets.calories, data?.goal, india), data?.ramzanMode === true),
      breakfast: data?.skipBreakfast ? "skip" : undefined,
      diet: data?.dietaryPreference,
      region: data?.indianRegion ?? "all",
      allergies: (data?.allergies ?? []).filter((name) => name !== "none"),
      typedAllergies: "",
      dislikes: data?.dislikedFoods ?? [],
      meatDays: data?.meatDays,
      cookingMinutes: data?.cookingMinutes ?? {},
      mealCooks: data?.mealCooks ?? {},
      leftovers: data?.leftovers ?? false,
      appliances: data?.kitchenAppliances ?? DEFAULT_KITCHEN_APPLIANCES,
      pantry: data?.pantryStaples ?? [],
      budget: isTier ? savedBudget : "own",
      ownBudget: isTier ? "" : savedBudget.replace(/[^\d.]/g, ""),
      cityTier: data?.cityTier ?? "tier2",
      prices: typedPrices(data?.staplePrices),
      weekendBanking: data?.weekendBanking === true,
      protein: undefined,
    };
  });
  const change = (patch: Partial<PlanAnswers>) => {
    setAnswers((now) => ({ ...now, ...patch }));
  };

  const diet = answers.diet ?? "none";
  const { mealsPerDay: patternMeals, ramzanMode } = settingsOfPattern(answers.pattern);
  // A saved fast with an extra meal keeps it, unless another pattern is picked.
  const savedMeals = data?.ramzanMode && answers.pattern === "fasting" ? data.mealsPerDay : undefined;
  const mealsPerDay = savedMeals === undefined ? patternMeals : resolveMealsPerDay(savedMeals, targets.calories);
  const allergies = mergeAllergies(answers.allergies, answers.typedAllergies);
  const isOwnBudget = answers.budget === "own" && Number(answers.ownBudget) > 0;
  const monthlyBudget = isOwnBudget
    ? `${locale.currencySymbol}${answers.ownBudget.trim()}`
    : answers.budget === "own"
      ? "moderate"
      : answers.budget;
  const settings = {
    meatDays: answers.meatDays,
    kitchenAppliances: answers.appliances,
    indianRegion: answers.region === "all" ? undefined : answers.region,
    pantryStaples: answers.pantry.length > 0 ? answers.pantry : undefined,
    weekendBanking: answers.weekendBanking,
    ramzanMode,
    skipBreakfast: answers.breakfast === "skip" && canSkipBreakfast(answers.pattern),
    cityTier: answers.cityTier,
    staplePrices: parsePrices(answers.prices),
    cookingMinutes: answers.cookingMinutes,
    mealCooks: answers.mealCooks,
    leftovers: answers.leftovers,
  };
  const request = {
    dietaryPreference: diet,
    culinaryPreference: "indian" as const,
    allergies,
    monthlyBudget,
    mealsPerDay,
    weekendBanking: answers.weekendBanking,
    ramzanMode,
    avoidFoods: answers.dislikes.length > 0 ? answers.dislikes : undefined,
    targetCalories: targets.calories,
    targetMacros: withProtein({ protein: targets.protein, carbs: targets.carbs, fat: targets.fat }, answers.protein),
    profile: data ? { ...data, ...settings } : undefined,
  };

  /** Makes the plan in the background; the Food tab shows its steps, or an error with a retry. */
  const start = () => {
    // A new plan should differ from the one it replaces.
    const variant = currentPlan ? (currentPlan.generator?.variant ?? 0) + 1 : undefined;
    void runPlanGeneration("meal", {
      errorMessage: "Couldn't make your plan. Your answers are saved.",
      generate: () => generatePersonalizedMealPlan({ ...request, variant }),
      save: (plan) => {
        saveActiveMealPlan(plan);
        haptic.success();
        trackEvent("meal_plan_generated", {
          diet,
          meals_per_day: mealsPerDay,
          budget_tier: monthlyBudget,
          weekend_banking: answers.weekendBanking,
          ramzan_mode: ramzanMode,
          is_regenerate: currentPlan !== null,
        });
      },
    });

    // Saved now, not when the plan lands, so edits made meanwhile aren't overwritten.
    if (data && !data.travel?.active) {
      updateProfileData({
        ...data,
        ...settings,
        dietaryPreference: diet,
        culinaryPreference: "indian",
        allergies,
        monthlyBudget,
        dislikedFoods: answers.dislikes,
        // The ideal is left unset, so it follows the targets as they change.
        mealsPerDay: mealsPerDay === idealMeals ? undefined : mealsPerDay,
      });
    }
    if (settings.skipBreakfast) {
      updateNotificationSettings({ mealSlots: { ...reminders.mealSlots, breakfast: false } });
    } else if (typeof answers.breakfast === "number") {
      updateNotificationSettings({
        mealSlots: { ...reminders.mealSlots, breakfast: true },
        slotTimes: { ...reminders.slotTimes, breakfast: answers.breakfast * 60 },
      });
    }
    router.replace("/app/(tabs)/diet");
  };

  /** Turns "only a kettle, no meat on Tuesdays" into answers. Returns what was understood, or why not. */
  const applyNote = async (note: string): Promise<string> => {
    let parsed = parsePlanConstraintNote(note, locale.isIndianRegion);
    const isUnderstood =
      parsed.avoidFoods.length > 0 || (parsed.meatFreeWeekdays?.length ?? 0) > 0 || (parsed.kitchenAppliances?.length ?? 0) > 0;
    if (!isUnderstood) {
      try {
        parsed = await parsePlanConstraints({ note, isIndianRegion: locale.isIndianRegion });
      } catch (error) {
        if (handleAuthRequiredError(error, "Sign in so we can read your note.")) return "Sign in so we can read your note.";
        return "Couldn't read that. Try again when you're online, or pick the foods above.";
      }
    }
    const { avoidFoods, kitchenAppliances, meatFreeWeekdays, summary } = parsed;
    setAnswers((now) => ({
      ...now,
      dislikes: [...new Set([...now.dislikes, ...avoidFoods])],
      ...(kitchenAppliances?.length ? { appliances: kitchenAppliances } : {}),
      ...(meatFreeWeekdays?.length
        ? { meatDays: (now.meatDays ?? ALL_DAYS).filter((day) => !meatFreeWeekdays.includes(day)) }
        : {}),
    }));
    return `Added: ${summary}`;
  };

  return {
    answers,
    change,
    start,
    applyNote,
    request,
    diet,
    allergies,
    idealMeals,
    currentPlan,
    currencySymbol: locale.currencySymbol,
    /** The breakfast time shown before one is picked: the nearest to the reminder's. */
    breakfastHour: typeof answers.breakfast === "number" ? answers.breakfast : nearestBreakfastHour(reminders.slotTimes.breakfast),
    startsOnSummary: currentPlan !== null && data?.dietaryPreference !== undefined,
  };
}

export type PlanSetup = ReturnType<typeof usePlanSetup>;
