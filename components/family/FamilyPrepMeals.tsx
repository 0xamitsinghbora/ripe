import { StyleSheet, View } from "react-native";
import { ChefHatIcon } from "lucide-react-native";

import EmptyState from "@/components/ui/EmptyState";
import ErrorBanner from "@/components/ui/ErrorBanner";
import Skeleton from "@/components/ui/Skeleton";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import { formatAmount } from "@/lib/food/formatAmount";
import { portionLine, prepFoodName, prepMealName } from "@/lib/family/familyPrepView";
import type { FamilyPrepState } from "@/lib/family/useFamilyPrep";
import { radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";

type Props = { state: FamilyPrepState; onRetry: () => void };

/** One day of the cook's list: a card per meal, each dish with everyone's portion. */
export default function FamilyPrepMeals({ state, onRetry }: Props) {
  const { color } = useColors();

  if (state.status === "loading") {
    return (
      <View style={styles.stack} accessibilityLabel="Loading the family's plans">
        <Skeleton style={styles.cardBlock} />
        <Skeleton style={styles.cardBlock} />
      </View>
    );
  }

  if (state.status === "error") {
    return <ErrorBanner message={state.message} actionLabel="Try again" onAction={onRetry} />;
  }

  if (state.meals.length === 0) {
    return (
      <EmptyState
        icon={ChefHatIcon}
        title="Nothing planned yet"
        message="Plans show up here once family members make a meal plan."
      />
    );
  }

  return (
    <View style={styles.stack}>
      {state.meals.map((meal) => (
        <Surface key={meal.mealType} padding="lg" style={styles.card}>
          <Text variant="overline" tone="textSecondary">
            {prepMealName(meal.mealType)}
          </Text>
          {meal.dishes.map((dish, i) => (
            <View
              key={dish.name}
              style={[styles.dish, i > 0 ? { borderTopColor: color("border"), ...styles.divided } : null]}
            >
              <View style={styles.dishHead}>
                <Text variant="headline" style={styles.dishName}>
                  {prepFoodName(dish.name)}
                </Text>
                <Text variant="headline">{formatAmount(dish.name, dish.totalGrams)}</Text>
              </View>
              <Text variant="subhead" tone="textSecondary">
                {portionLine(dish)}
              </Text>
            </View>
          ))}
        </Surface>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: {
    gap: space.lg,
  },
  card: {
    gap: space.sm,
  },
  cardBlock: {
    height: space["3xl"] * 5,
    borderRadius: radius.lg,
  },
  dish: {
    gap: space.xs,
    paddingVertical: space.sm,
  },
  divided: {
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  dishHead: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: space.md,
  },
  dishName: {
    flex: 1,
    minWidth: 0,
  },
});
