import { StyleSheet, View } from "react-native";
import { CheckIcon, PlusIcon } from "lucide-react-native";
import Animated, { ZoomIn } from "react-native-reanimated";
import Button from "../ui/Button";
import Surface from "../ui/Surface";
import Text from "../ui/Text";
import type { DietPlanMeal } from "@/lib/server/types";
import { radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { useTranslation } from "@/lib/i18n";

type Props = {
  meal: DietPlanMeal;
  index: number;
  logged: boolean;
  onLog: () => void;
};

/** One planned meal: slot, name, kcal + macro dots, foods with grams, log button. */
export default function DietMealCard({ meal, index, logged, onLog }: Props) {
  const { t } = useTranslation();
  const { color } = useColors();
  const slot = meal.mealType ? meal.mealType[0].toUpperCase() + meal.mealType.slice(1) : t("dietPlan.meal", { count: index + 1 });

  return (
    <Surface style={styles.card}>
      <View style={styles.header}>
        <View style={styles.flex}>
          <Text variant="caption" tone="textSecondary">
            {slot.toUpperCase()}
          </Text>
          <Text variant="headline">{meal.name}</Text>
        </View>
        {meal.estimatedCost ? (
          <Text variant="subhead" tone="textSecondary" numeric>
            {meal.estimatedCost}
          </Text>
        ) : null}
      </View>

      <View style={styles.macros}>
        <Text variant="subhead" numeric style={styles.kcal}>
          {meal.totalCalories} kcal
        </Text>
        {(
          [
            ["P", meal.totalMacros?.protein, color("protein")],
            ["C", meal.totalMacros?.carbs, color("carbs")],
            ["F", meal.totalMacros?.fat, color("fat")],
          ] as const
        ).map(([k, v, c]) => (
          <View key={k} style={styles.macro}>
            <View style={[styles.dot, { backgroundColor: c }]} />
            <Text variant="caption" tone="textSecondary" numeric>
              {Math.round(v ?? 0)}g {k}
            </Text>
          </View>
        ))}
      </View>

      <View style={[styles.foods, { borderColor: color("border") }]}>
        {meal.foods.map((food, i) => (
          <View key={`${food.name}-${i}`} style={styles.food}>
            <Text variant="body" style={styles.flex} numberOfLines={1}>
              {food.name}
            </Text>
            <Text variant="subhead" tone="textSecondary" numeric>
              {food.grams} g
            </Text>
          </View>
        ))}
      </View>

      <Button variant={logged ? "outline" : "secondary"} size="sm" onPress={onLog} disabled={logged}>
        <View style={styles.inline}>
          {logged ? (
            <Animated.View entering={ZoomIn.springify()}>
              <CheckIcon size={16} strokeWidth={2.5} color={color("success")} />
            </Animated.View>
          ) : (
            <PlusIcon size={16} strokeWidth={2.25} color={color("text")} />
          )}
          <Text variant="subhead" style={styles.semibold}>
            {logged ? t("dietPlan.loggedToToday") : t("dietPlan.logToToday")}
          </Text>
        </View>
      </Button>
    </Surface>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: space.md,
  },
  header: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: space.md,
  },
  flex: {
    flex: 1,
  },
  macros: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: space.md,
  },
  kcal: {
    fontWeight: "600",
  },
  macro: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: radius.full,
  },
  foods: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: space.md,
    gap: space.sm,
  },
  food: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
  },
  inline: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
  },
  semibold: {
    fontWeight: "600",
  },
});
