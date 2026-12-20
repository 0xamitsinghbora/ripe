import { useRouter } from "expo-router";
import { Toast } from "@/components/ui/Toast";
import { handleAuthRequiredError } from "@/lib/auth/authModalBus";
import { copyMeal } from "@/lib/db/repositories/foodShortcutsRepository";
import { deleteMeal, getMeal, moveMeal, restoreMeal } from "@/lib/db/repositories/mealRepository";
import { getRecipeSavedFrom, saveMealAsRecipe } from "@/lib/db/repositories/recipeRepository";
import { reidentifyMeal } from "@/lib/meal/analyzeMeal";
import { currentSlot, showMealLogged } from "@/lib/meal/mealLogged";
import { getPaywallGateReason } from "@/lib/pricing/entitlementStore";
import { haptic } from "@/lib/ui/haptics";
import logError from "@/lib/utils/logError";
import { DAY_MS } from "@/shared/math";

/** What can be done to a logged meal, with the toasts that say it happened. */
export default function useMealActions(mealId: string, slotLabel: string) {
  const router = useRouter();

  const selectAlternative = (label: string) => {
    reidentifyMeal(mealId, label).catch((error: unknown) => {
      // The same way again, so a second failure says so too.
      const retry = () => {
        selectAlternative(label);
      };
      if (handleAuthRequiredError(error, "Sign in to switch meal items with AI.", retry)) return;
      if (getPaywallGateReason(error)) {
        router.push({ pathname: "/app/(settings)/pro", params: { reason: "quota" } });
        return;
      }
      logError("Failed to switch meal food", error);
      Toast.show({ text: "Couldn't switch this food. Try again.", variant: "error" });
    });
  };

  const logAgain = () => {
    try {
      const slot = currentSlot();
      showMealLogged(copyMeal(mealId, slot), slot);
    } catch (error) {
      logError("Log meal again failed", error);
      Toast.show({ text: "Couldn't log this meal again.", variant: "error" });
    }
  };

  /** The same meal on another day, in its own slot: tomorrow at the same time, or today now. */
  const copyToDay = (day: "today" | "tomorrow") => {
    const meal = getMeal(mealId);
    if (!meal) return;
    try {
      const id = copyMeal(mealId);
      if (day === "tomorrow") {
        moveMeal(id, { mealType: meal.mealType ?? currentSlot(), createdAt: meal.createdAt + DAY_MS });
      }
      haptic.success();
      Toast.show({
        text: `Copied to ${day}`,
        variant: "success",
        action: {
          label: "Undo",
          onPress: () => {
            deleteMeal(id);
          },
        },
      });
    } catch (error) {
      logError("Copy meal failed", error);
      Toast.show({ text: "Couldn't copy this meal.", variant: "error" });
    }
  };

  const saveAsUsual = (name?: string) => {
    const alreadySaved = getRecipeSavedFrom(mealId) !== null;
    const recipe = saveMealAsRecipe(mealId, name);
    if (!recipe) {
      Toast.show({ text: "This meal has no foods to save yet.", variant: "error" });
      return;
    }
    haptic.success();
    Toast.show({ text: alreadySaved ? "Already in your meals" : `${recipe.name} saved to your meals`, variant: "success" });
  };

  /** The meal screen leaves on its own once the meal is gone: one navigation, not two. */
  const remove = () => {
    const deleted = deleteMeal(mealId);
    if (!deleted) return;
    haptic.warning();
    Toast.show({
      text: `${slotLabel} deleted`,
      action: {
        label: "Undo",
        onPress: () => {
          restoreMeal(deleted);
        },
      },
    });
  };

  return { selectAlternative, logAgain, copyToDay, saveAsUsual, remove };
}
