import { AppleIcon, DumbbellIcon, MoonIcon, SoupIcon, SunriseIcon, type LucideIcon } from "lucide-react-native";
import type { FamilyKey } from "@/lib/ui/tokens";
import type { MealType } from "@/shared/domain";

const SLOTS: Record<MealType, { family: FamilyKey; icon: LucideIcon }> = {
  breakfast: { family: "carbs", icon: SunriseIcon },
  lunch: { family: "fiber", icon: SoupIcon },
  snack: { family: "protein", icon: AppleIcon },
  dinner: { family: "train", icon: MoonIcon },
  pre_workout: { family: "train", icon: DumbbellIcon },
  post_workout: { family: "train", icon: DumbbellIcon },
};

/** The colour and icon a meal slot has everywhere. A meal with no slot looks like a snack. */
export function mealSlot(mealType: MealType | undefined) {
  return SLOTS[mealType ?? "snack"];
}
