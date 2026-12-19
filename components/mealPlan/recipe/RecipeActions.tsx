import { EllipsisIcon, HeartIcon, PinIcon, PinOffIcon, Share2Icon } from "lucide-react-native";
import { useState } from "react";
import { Share, StyleSheet, View } from "react-native";
import Popover from "@/components/ui/Popover";
import RoundButton from "@/components/ui/RoundButton";
import { Toast } from "@/components/ui/Toast";
import { useRecipes } from "@/lib/db/hooks";
import { deleteRecipe, planMealSignature, savePlanMealAsRecipe } from "@/lib/db/repositories/recipeRepository";
import { getAutopilotStaples, toggleAutopilotStaple } from "@/lib/food/personal";
import { haptic } from "@/lib/ui/haptics";
import { space } from "@/lib/ui/tokens";
import type { DietPlanMeal } from "@/shared/plans";

type Props = {
  meal: DietPlanMeal;
  /** The recipe as a message for whoever cooks. */
  cookCard: () => string;
};

/** Save, share, and keep the dish in new plans. */
export default function RecipeActions({ meal, cookCard }: Props) {
  const signature = planMealSignature(meal);
  const saved = useRecipes().find((recipe) => recipe.sourcePlanMeal === signature);
  const key = meal.name.toLowerCase().trim();
  const [isKept, setIsKept] = useState(() => getAutopilotStaples().includes(key));

  const toggleSaved = () => {
    if (saved) {
      const undo = deleteRecipe(saved.id);
      Toast.show({
        text: "Removed from your recipes",
        variant: "success",
        ...(undo ? { action: { label: "Undo", onPress: undo } } : {}),
      });
      return;
    }
    if (!savePlanMealAsRecipe(meal)) {
      Toast.show({ text: "This meal has no foods to save yet.", variant: "error" });
      return;
    }
    haptic.success();
    Toast.show({ text: "Saved to your recipes", variant: "success" });
  };
  const toggleKept = () => {
    const next = toggleAutopilotStaple(meal.name).includes(key);
    setIsKept(next);
    haptic.selection();
    Toast.show({ text: next ? "New plans will keep this dish" : "New plans may leave this dish out", variant: "success" });
  };

  return (
    <View style={styles.row}>
      <RoundButton icon={HeartIcon} label={saved ? "Remove from your recipes" : "Save recipe"} isOn={saved !== undefined} onPress={toggleSaved} />
      <Popover
        width={240}
        trigger={<RoundButton icon={EllipsisIcon} label="More options" />}
        options={[
          {
            Icon: Share2Icon,
            text: "Share with the cook",
            onPress: () => {
              void Share.share({ message: cookCard(), title: meal.name });
            },
          },
          { Icon: isKept ? PinOffIcon : PinIcon, text: isKept ? "Stop keeping in plans" : "Keep in new plans", onPress: toggleKept },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({ row: { flexDirection: "row", gap: space.sm } });
