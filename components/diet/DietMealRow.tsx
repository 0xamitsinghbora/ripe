import { StyleSheet, View } from "react-native";
import { ArrowLeftRightIcon, CheckIcon, ChefHatIcon, XIcon } from "lucide-react-native";
import Animated, { ZoomIn } from "react-native-reanimated";
import PressableScale from "../ui/PressableScale";
import Text from "../ui/Text";
import type { DietPlanMeal, PlanMealStatus } from "@/shared/plans";
import { minTouch, radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { useTranslation } from "@/lib/i18n";
import { formatAmount } from "@/lib/food/formatAmount";

type Props = {
  meal: DietPlanMeal;
  index: number;
  /** Today's mark, if any. */
  status?: PlanMealStatus["status"];
  onEat: () => void;
  /** Takes the mark back off (and the meal out of the log, if eaten). */
  onUndo: () => void;
  onSwap: () => void;
  /** Opens how to cook it. */
  onRecipe: () => void;
};

const CHECK = 28;
const SWAP = 32;

/**
 * One planned meal as a row in the day's list: a check circle to mark it
 * eaten (tap again to undo), slot and name, kcal, the foods on one line, and
 * Recipe and Swap buttons (tapping the name or foods opens the recipe too). Skipped marks from before still show, dimmed, until undone.
 */
export default function DietMealRow({ meal, index, status, onEat, onUndo, onSwap, onRecipe }: Props) {
  const { t } = useTranslation();
  const { color } = useColors();
  const slot = meal.mealType
    ? t(`mealType.${meal.mealType}`, undefined, meal.mealType)
    : t("dietPlan.meal", { count: index + 1 });

  const eaten = status === "eaten";
  const skipped = status === "skipped";
  const foods = meal.foods.map((f) => `${f.name} ${formatAmount(f.name, f.grams, t)}`).join("  ·  ");
  const macros = meal.totalMacros;

  return (
    <View style={[styles.row, skipped && styles.dimmed]}>
      <PressableScale
        accessibilityRole="checkbox"
        accessibilityState={{ checked: eaten }}
        accessibilityLabel={
          status ? t("dietPlan.unmark", { name: meal.name }) : t("dietPlan.markEaten", { name: meal.name })
        }
        hitSlop={(minTouch - CHECK) / 2}
        onPress={status ? onUndo : onEat}
        style={[
          styles.check,
          eaten
            ? {
                backgroundColor: color("success"),
                borderColor: color("success"),
              }
            : skipped
              ? { backgroundColor: color("fill"), borderColor: color("fill") }
              : { borderColor: color("textTertiary") },
        ]}
      >
        {status ? (
          <Animated.View entering={ZoomIn.springify()}>
            {eaten ? (
              <CheckIcon size={16} strokeWidth={3} color={color("onColor")} />
            ) : (
              <XIcon size={14} strokeWidth={2.5} color={color("textSecondary")} />
            )}
          </Animated.View>
        ) : null}
      </PressableScale>

      <View style={styles.body}>
        <PressableScale
          onPress={onRecipe}
          feedback="selection"
          accessibilityRole="button"
          accessibilityLabel={`${t("recipe.open")}: ${meal.name}`}
          style={styles.opener}
        >
          <View style={styles.titleRow}>
            <View style={styles.flex}>
              <Text variant="caption" tone="textSecondary">
                {slot}
              </Text>
              <Text variant="headline" tone={eaten ? "textSecondary" : "text"}>
                {meal.name}
              </Text>
            </View>
            <View style={styles.right}>
              <Text variant="headline" numeric tone={eaten ? "textSecondary" : "text"}>
                {meal.totalCalories}
                <Text variant="caption" tone="textTertiary">
                  {" "}
                  kcal
                </Text>
              </Text>
              {meal.estimatedCost ? (
                <Text variant="caption" tone="textTertiary" numeric>
                  {meal.estimatedCost}
                </Text>
              ) : null}
            </View>
          </View>

          {foods ? (
            <Text variant="subhead" tone="textSecondary">
              {foods}
            </Text>
          ) : null}
        </PressableScale>

        <View style={styles.footer}>
          <View style={styles.macros}>
            {(
              [
                ["P", macros?.protein, color("protein")],
                ["C", macros?.carbs, color("carbs")],
                ["F", macros?.fat, color("fat")],
              ] as const
            ).map(([k, v, c]) => (
              <View key={k} style={styles.macro}>
                <View style={[styles.dot, { backgroundColor: c }]} />
                <Text variant="caption" tone="textSecondary" numeric>
                  {k} {Math.round(v ?? 0)}
                </Text>
              </View>
            ))}
          </View>

          <View style={styles.actions}>
            <PressableScale
              accessibilityRole="button"
              accessibilityLabel={`${t("recipe.open")}: ${meal.name}`}
              hitSlop={(minTouch - SWAP) / 2}
              onPress={onRecipe}
              feedback="selection"
              style={[styles.swap, { backgroundColor: color("fill") }]}
            >
              <ChefHatIcon size={14} strokeWidth={2.25} color={color("text")} />
              <Text variant="subhead" style={styles.swapLabel}>
                {t("recipe.button")}
              </Text>
            </PressableScale>
            {status ? (
              <Text
                variant="caption"
                style={{
                  color: eaten ? color("success") : color("textSecondary"),
                }}
              >
                {eaten ? t("dietPlan.eaten") : t("dietPlan.skipped")}
              </Text>
            ) : (
              <PressableScale
                accessibilityRole="button"
                accessibilityLabel={`${t("dietPlan.swap")}: ${meal.name}`}
                hitSlop={(minTouch - SWAP) / 2}
                onPress={onSwap}
                feedback="selection"
                style={[styles.swap, { backgroundColor: color("fill") }]}
              >
                <ArrowLeftRightIcon size={14} strokeWidth={2.25} color={color("text")} />
                <Text variant="subhead" style={styles.swapLabel}>
                  {t("dietPlan.swap")}
                </Text>
              </PressableScale>
            )}
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: space.md,
    paddingHorizontal: space.lg,
    paddingVertical: space.lg,
  },
  dimmed: {
    opacity: 0.55,
  },
  check: {
    width: CHECK,
    height: CHECK,
    borderRadius: radius.full,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
    marginTop: space.md,
  },
  body: {
    flex: 1,
    gap: space.sm,
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: space.md,
  },
  flex: {
    flex: 1,
    gap: 2,
  },
  right: {
    alignItems: "flex-end",
    gap: 2,
    marginTop: space.lg,
  },
  footer: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space.md,
  },
  opener: {
    gap: space.sm,
  },
  actions: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
  },
  macros: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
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
  swap: {
    height: SWAP,
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
    paddingHorizontal: space.md,
    borderRadius: radius.full,
  },
  swapLabel: {
    fontWeight: "600",
  },
});
