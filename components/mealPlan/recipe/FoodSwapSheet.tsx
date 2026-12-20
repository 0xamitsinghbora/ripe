import { useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import ListSection from "@/components/ui/ListSection";
import ModalSheet from "@/components/ui/ModalSheet";
import PressableRow from "@/components/ui/PressableRow";
import Text from "@/components/ui/Text";
import { Toast } from "@/components/ui/Toast";
import { useProfile } from "@/lib/db/hooks";
import { getActiveMealPlan, saveActiveMealPlan } from "@/lib/db/repositories/mealPlanRepository";
import { rememberPlanMealOutcome } from "@/lib/food/personal";
import { replacePlanMeal, type PlanDayRef } from "@/lib/mealPlan/planDay";
import useFoodName from "@/lib/mealPlan/useFoodName";
import { haptic } from "@/lib/ui/haptics";
import { space } from "@/lib/ui/tokens";
import type { DietaryPreference, DietPlan, DietPlanMeal } from "@/shared/plans";
import { suggestFoodSwaps, withSwappedFood, type FoodSwapOption } from "@/shared/plans/foodSwap";

type Props = {
  plan: DietPlan;
  day: PlanDayRef;
  index: number;
  diet: DietaryPreference;
  meal: DietPlanMeal;
  /** How much of the planned portion is on the plate, so the amounts here match it. */
  portion: number;
  /** Which of the meal's foods is being swapped; null closes the sheet. */
  foodIndex: number | null;
  onClose: () => void;
};

/** Foods that can stand in for one on the plate. Found on the phone, so it works offline. */
export default function FoodSwapSheet({ foodIndex, onClose, ...rest }: Props) {
  // Keep showing the last food while the sheet slides away.
  const [shown, setShown] = useState(foodIndex);
  if (foodIndex !== null && foodIndex !== shown) setShown(foodIndex);
  return (
    <ModalSheet visible={foodIndex !== null} onClose={onClose}>
      {shown === null ? null : <Options {...rest} foodIndex={shown} onClose={onClose} />}
    </ModalSheet>
  );
}

function Options({ plan, day, index, diet, meal, portion, foodIndex, onClose }: Props & { foodIndex: number }) {
  const { data } = useProfile();
  const foodName = useFoodName();
  const food = meal.foods.at(foodIndex);
  if (!food) return null;
  const { mealType } = meal;
  const options = suggestFoodSwaps({
    food,
    mealTime: mealType === "breakfast" || mealType === "lunch" || mealType === "dinner" ? mealType : "snack",
    diet,
    allergies: (plan.allergies ?? []).filter((name) => name !== "none"),
    avoid: data?.dislikedFoods,
    mealFoods: meal.foods.map((item) => item.name),
  });

  const choose = (option: FoodSwapOption) => {
    saveActiveMealPlan(replacePlanMeal(plan, day, index, withSwappedFood(meal, foodIndex, option)));
    rememberPlanMealOutcome([food.name], "swappedOut");
    rememberPlanMealOutcome([option.food.name], "swappedIn");
    onClose();
    haptic.success();
    Toast.show({
      text: `Swapped for ${option.label}`,
      variant: "success",
      action: {
        label: "Undo",
        onPress: () => {
          // On the plan as it is now, so other changes made since stay.
          const now = getActiveMealPlan();
          if (now) saveActiveMealPlan(replacePlanMeal(now, day, index, meal));
        },
      },
    });
  };

  return (
    <>
      <Text variant="title2" weight="800" accessibilityRole="header">
        {`Swap ${foodName(food.name)} for`}
      </Text>
      {options.length > 0 ? (
        <ScrollView style={styles.scroll} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <ListSection>
            {options.map((option) => (
              <PressableRow
                key={option.food.name}
                accessibilityRole="button"
                onPress={() => {
                  choose(option);
                }}
                style={styles.row}
              >
                <View style={styles.text}>
                  <Text weight="600">{option.label}</Text>
                  <Text variant="caption" tone="textSecondary" numeric>
                    {`${Math.round(option.food.grams * portion)} g · ${Math.round((option.food.calories ?? 0) * portion)} kcal`}
                  </Text>
                </View>
                {option.why ? (
                  <Text variant="caption" weight="700">
                    {option.why}
                  </Text>
                ) : null}
              </PressableRow>
            ))}
          </ListSection>
        </ScrollView>
      ) : (
        <Text tone="textSecondary">Nothing else fits here. You can swap the whole meal from the Food tab.</Text>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  scroll: { flexShrink: 1 },
  // Room for the card's shadow, which the scroll view would cut.
  content: { padding: 2 },
  row: { flexDirection: "row", alignItems: "center", gap: space.md, minHeight: 56, paddingHorizontal: 14, paddingVertical: space.sm },
  text: { flex: 1, minWidth: 0 },
});
