import { getProfile, updateProfileData } from "@/lib/db/repositories/profileRepository";
import { updateNotificationSettings } from "@/lib/notifications/notifications";
import type { WeeklyAction } from "./weeklyInsight";

/** What the screen does after the change: remake the meal plan, or open the workout tab. */
export type WeeklyActionFollowUp = { next: "remake_meal_plan" } | { next: "none" } | { next: "open_workout" };

/**
 * Carries out the weekly report's "Add to my plan". The meal plan isn't
 * remade here: the screen does it with its usual progress state.
 */
export function applyWeeklyAction(action: WeeklyAction): WeeklyActionFollowUp {
  switch (action.kind) {
    case "add_snack": {
      const data = getProfile().data;
      if (!data) return { next: "none" };
      updateProfileData({ ...data, mealsPerDay: action.mealsPerDay });
      return { next: "remake_meal_plan" };
    }
    case "meal_reminders":
      updateNotificationSettings({ mealReminders: true });
      return { next: "none" };
    case "short_workout":
      return { next: "open_workout" };
  }
}
