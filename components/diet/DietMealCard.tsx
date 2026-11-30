import { StyleSheet, View } from "react-native";
import { ArrowLeftRightIcon, CheckIcon, Undo2Icon, XIcon } from "lucide-react-native";
import Animated, { ZoomIn } from "react-native-reanimated";
import Button from "../ui/Button";
import Surface from "../ui/Surface";
import Text from "../ui/Text";
import type { DietPlanMeal, PlanMealStatus } from "@/shared/plans";
import { radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { useTranslation } from "@/lib/i18n";
import { formatAmount } from "@/lib/food/formatAmount";

type Props = {
  meal: DietPlanMeal;
  index: number;
  /** Today's mark, if any. */
  status?: PlanMealStatus["status"];
  onEat: () => void;
  onSkip: () => void;
  /** Takes the mark back off (and the meal out of the log, if eaten). */
  onUndo: () => void;
  onSwap: () => void;
};

/**
 * One planned meal: slot, name, kcal + macro dots, foods with grams, and what
 * happened to it today (eaten, skipped, or swapped for something else).
 */
export default function DietMealCard({ meal, index, status, onEat, onSkip, onUndo, onSwap }: Props) {
  const { t } = useTranslation();
  const { color } = useColors();
  const slot = meal.mealType ? t(`mealType.${meal.mealType}`, undefined, meal.mealType) : t("dietPlan.meal", { count: index + 1 });

  return (
    <Surface style={[styles.card, status === "skipped" && styles.dimmed]}>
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
              {formatAmount(food.name, food.grams, t)}
            </Text>
          </View>
        ))}
      </View>

      {status ? (
        <View style={styles.actions}>
          <View style={[styles.inline, styles.flex]}>
            <Animated.View entering={ZoomIn.springify()}>
              {status === "eaten" ? (
                <CheckIcon size={18} strokeWidth={2.5} color={color("success")} />
              ) : (
                <XIcon size={18} strokeWidth={2.25} color={color("textSecondary")} />
              )}
            </Animated.View>
            <Text variant="subhead" style={styles.semibold} tone={status === "eaten" ? "text" : "textSecondary"}>
              {status === "eaten" ? t("dietPlan.eatenToday") : t("dietPlan.skippedToday")}
            </Text>
          </View>
          <Button variant="ghost" size="sm" onPress={onUndo} accessibilityLabel={t("dietPlan.undo")}>
            <View style={styles.inline}>
              <Undo2Icon size={16} strokeWidth={2} color={color("textSecondary")} />
              <Text variant="subhead" tone="textSecondary">
                {t("dietPlan.undo")}
              </Text>
            </View>
          </Button>
        </View>
      ) : (
        <View style={styles.actions}>
          <Button variant="secondary" size="sm" onPress={onEat} style={styles.flex}>
            <View style={styles.inline}>
              <CheckIcon size={16} strokeWidth={2.25} color={color("text")} />
              <Text variant="subhead" style={styles.semibold}>
                {t("dietPlan.ateIt")}
              </Text>
            </View>
          </Button>
          <Button variant="outline" size="sm" onPress={onSkip}>
            <Text variant="subhead" style={styles.semibold}>
              {t("dietPlan.skip")}
            </Text>
          </Button>
          <Button variant="outline" size="sm" onPress={onSwap} accessibilityLabel={t("dietPlan.swap")}>
            <View style={styles.inline}>
              <ArrowLeftRightIcon size={16} strokeWidth={2} color={color("text")} />
              <Text variant="subhead" style={styles.semibold}>
                {t("dietPlan.swap")}
              </Text>
            </View>
          </Button>
        </View>
      )}
    </Surface>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: space.md,
  },
  dimmed: {
    opacity: 0.6,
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
  actions: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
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
