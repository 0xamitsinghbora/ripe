import { useRouter } from "expo-router";
import { StyleSheet, View } from "react-native";
import ListRow from "@/components/ui/ListRow";
import ListSection from "@/components/ui/ListSection";
import PressableScale from "@/components/ui/PressableScale";
import Stepper from "@/components/ui/Stepper";
import Text from "@/components/ui/Text";
import { updateMealItemGrams } from "@/lib/db/repositories/mealRepository";
import { formatAmount } from "@/lib/food/formatAmount";
import type { OilLevel } from "@/lib/food/oilLevel";
import { space } from "@/lib/ui/tokens";
import type { MealItemReview } from "@/shared/domain";
import { foodUnit, stepGrams } from "@/shared/food/foodUnits";
import { formatInteger } from "@/shared/math";

export type MealFood = {
  id: string;
  name: string;
  calories: number;
  grams: number;
  /** Why this food needs a glance (photo model unsure, or portion out of range). */
  review?: MealItemReview;
  /** Set for oil-heavy dishes. */
  oil?: OilLevel;
  /** Where the food is on the photo, for the outline over it. */
  box?: [number, number, number, number];
};

const kcalText = (food: MealFood) => `${formatInteger(food.calories)} kcal`;
const reviewText = (food: MealFood) =>
  food.review === undefined ? undefined : food.review === "unsure" ? "Not sure about this one" : "Is this amount right?";

/** The foods of a meal: step the portion right here, or (`editable` off) tap one to open it. */
export default function MealFoods({ foods, editable = false }: { foods: MealFood[]; editable?: boolean }) {
  const router = useRouter();
  const open = (food: MealFood) => {
    router.push({ pathname: "/app/(mealItem)/mealItem", params: { mealItemId: food.id } });
  };
  if (foods.length === 0) return null;

  if (!editable) {
    return (
      <ListSection>
        {foods.map((food) => (
          <ListRow
            key={food.id}
            title={food.name}
            subtitle={[formatAmount(food.name, food.grams), reviewText(food)].filter(Boolean).join(" · ")}
            value={kcalText(food)}
            onPress={() => {
              open(food);
            }}
          />
        ))}
      </ListSection>
    );
  }

  return (
    <ListSection>
      {foods.map((food) => {
        const unit = foodUnit(food.name);
        const less = stepGrams(unit, food.grams, -1);
        const more = stepGrams(unit, food.grams, 1);
        return (
          <View key={food.id} style={styles.row}>
            <PressableScale
              scaleTo={0.98}
              accessibilityRole="button"
              accessibilityLabel={`${food.name}, ${kcalText(food)}`}
              accessibilityHint="Opens this food"
              onPress={() => {
                open(food);
              }}
              style={styles.text}
            >
              <Text weight="600" numberOfLines={2}>
                {food.name}
              </Text>
              <Text variant="caption" tone="textSecondary" numeric>
                {[kcalText(food), reviewText(food)].filter(Boolean).join(" · ")}
              </Text>
            </PressableScale>
            <Stepper
              value={food.grams}
              label={formatAmount(food.name, food.grams)}
              min={less === null ? food.grams : undefined}
              max={more === null ? food.grams : undefined}
              accessibilityLabel={`${food.name} amount`}
              onDecrement={() => {
                if (less !== null) updateMealItemGrams(food.id, less);
              }}
              onIncrement={() => {
                if (more !== null) updateMealItemGrams(food.id, more);
              }}
            />
          </View>
        );
      })}
    </ListSection>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: 64,
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    paddingVertical: 10,
    paddingStart: space.lg,
    paddingEnd: space.md,
  },
  text: { flex: 1, minWidth: 0, gap: 2 },
});
