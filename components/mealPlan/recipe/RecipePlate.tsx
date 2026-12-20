import { ArrowLeftRightIcon } from "lucide-react-native";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import ListSection from "@/components/ui/ListSection";
import PressableScale from "@/components/ui/PressableScale";
import Text from "@/components/ui/Text";
import { formatCookHouseholdUnit } from "@/lib/mealPlan/cookModeCard";
import type { PlanDayRef } from "@/lib/mealPlan/planDay";
import useFoodName from "@/lib/mealPlan/useFoodName";
import { minTouch, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import type { DietaryPreference, DietPlan, DietPlanMeal } from "@/shared/plans";
import FoodSwapSheet from "./FoodSwapSheet";

type Props = {
  title: string;
  meal: DietPlanMeal;
  /** Where the meal is in the plan. Leave out when its foods can't be swapped. */
  swap?: {
    plan: DietPlan;
    day: PlanDayRef;
    index: number;
    diet: DietaryPreference;
    /** The meal as it's in the plan: a swap is saved at its full portion. */
    meal: DietPlanMeal;
    /** How much of that portion is on the plate. */
    portion: number;
  };
};

/** The foods on the plate and how much of each. */
export default function RecipePlate({ title, meal, swap }: Props) {
  const { color } = useColors();
  const foodName = useFoodName();
  const [swapping, setSwapping] = useState<number | null>(null);
  return (
    <>
      <ListSection title={title}>
        {meal.foods.map((food, index) => (
          <View key={`${food.name}-${index}`} style={[styles.row, swap ? styles.rowWithSwap : null]}>
            <View style={styles.text}>
              <Text weight="600">{foodName(food.name)}</Text>
              <Text variant="caption" tone="textSecondary" numeric>
                {formatCookHouseholdUnit(food.name, food.grams)}
              </Text>
            </View>
            {swap ? (
              <PressableScale
                feedback="selection"
                accessibilityRole="button"
                accessibilityLabel={`Swap ${foodName(food.name)}`}
                onPress={() => {
                  setSwapping(index);
                }}
                style={styles.swap}
              >
                <ArrowLeftRightIcon size={18} strokeWidth={2} color={color("textSecondary")} />
              </PressableScale>
            ) : null}
          </View>
        ))}
      </ListSection>
      {swap ? (
        <FoodSwapSheet
          {...swap}
          foodIndex={swapping}
          onClose={() => {
            setSwapping(null);
          }}
        />
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", minHeight: 56, paddingHorizontal: 14, paddingVertical: space.sm },
  rowWithSwap: { paddingRight: space.xs },
  text: { flex: 1, minWidth: 0 },
  swap: { width: minTouch, height: minTouch, alignItems: "center", justifyContent: "center" },
});
