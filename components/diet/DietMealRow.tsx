import { StyleSheet, View } from "react-native";
import planMealLabel from "@/lib/mealPlan/planMealLabel";
import { ArrowLeftRightIcon, BookmarkCheckIcon, BookmarkIcon, CheckIcon, ChefHatIcon, ClockIcon, XIcon } from "lucide-react-native";
import Animated, { ZoomIn } from "react-native-reanimated";
import PressableScale from "../ui/PressableScale";
import Text from "../ui/Text";
import type { DietPlanMeal, PlanMealStatus } from "@/shared/plans";
import { minTouch, radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { useTranslation } from "@/lib/i18n";
import { formatAmount } from "@/lib/food/formatAmount";
import useFoodName from "@/lib/mealPlan/useFoodName";
import { useProfile } from "@/lib/db/hooks";

type Props = {
  meal: DietPlanMeal;
  index: number;
  /** Today's mark, if any. */
  status?: PlanMealStatus["status"];
  /** Marks it eaten; absent on a day other than today, which can't be marked. */
  onEat?: () => void;
  /** Takes the mark back off (and the meal out of the log, if eaten). */
  onUndo: () => void;
  onSwap: () => void;
  /** Opens how to cook it. */
  onRecipe: () => void;
  isStaple?: boolean;
  onToggleStaple?: () => void;
};

/** The circle drawn; the whole 48dp square around it takes the tap. */
const CHECK = 36;
const CHIP = 36;
const CHIP_SLOP = { top: (minTouch - CHIP) / 2, bottom: (minTouch - CHIP) / 2 };

/**
 * One planned meal as a row in the day's list: a check circle to mark it
 * eaten (tap again to undo), slot and name, kcal, the foods on one line, and
 * Recipe and Swap buttons (tapping the name or foods opens the recipe too). Skipped marks from before still show, dimmed, until undone.
 */
export default function DietMealRow({ meal, index, status, onEat, onUndo, onSwap, onRecipe, isStaple, onToggleStaple }: Props) {
  const { t } = useTranslation();
  const { color } = useColors();
  const foodName = useFoodName();
  const rollover = useProfile().data?.dayRolloverMinutes ?? 0;
  const slot = planMealLabel(t, meal, index, rollover);

  const eaten = status === "eaten";
  const skipped = status === "skipped";
  // A reheated leftover and the protein taken to the mess say so beside the food.
  const tag = (f: DietPlanMeal["foods"][number]) =>
    f.leftover ? ` (${t("dietPlan.leftover")})` : f.carry ? ` (${t("dietPlan.carry")})` : "";
  const foods = meal.foods.map((f) => `${foodName(f.name)} ${formatAmount(f.name, f.grams, t)}${tag(f)}`).join("  ·  ");
  const macros = meal.totalMacros;
  // How long it takes, or who makes it (ISS-070, ISS-072).
  const timing = meal.cook
    ? t(`dietPlan.cookBy.${meal.cook}`)
    : meal.minutes
      ? meal.minutes.total > meal.minutes.active
        ? t("dietPlan.minutesTotal", { active: meal.minutes.active, total: meal.minutes.total })
        : t("dietPlan.minutes", { active: meal.minutes.active })
      : undefined;
  // Tonight's dinner, cooked extra for tomorrow's lunch box (ISS-071).
  const cookExtra = (meal.cookExtra ?? [])
    .map((x) => t("dietPlan.cookExtra", { amount: formatAmount(x.name, x.grams, t), food: foodName(x.name) }))
    .join("  ·  ");

  return (
    <View style={[styles.row, skipped && styles.dimmed]}>
      {onEat ? (
      <PressableScale
        accessibilityRole="checkbox"
        accessibilityState={{ checked: eaten }}
        accessibilityLabel={
          status ? t("dietPlan.unmark", { name: meal.name }) : t("dietPlan.markEaten", { name: meal.name })
        }
        onPress={status ? onUndo : onEat}
        style={styles.checkTarget}
      >
        <View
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
                <CheckIcon size={20} strokeWidth={3} color={color("onColor")} />
              ) : (
                <XIcon size={18} strokeWidth={2.5} color={color("textSecondary")} />
              )}
            </Animated.View>
          ) : null}
        </View>
      </PressableScale>
      ) : null}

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
                {meal.antiCraving ? `${slot} · ${t("dietPlan.antiCravingTag")}` : slot}
              </Text>
              <Text variant="headline" tone={eaten ? "textSecondary" : "text"} numberOfLines={3} ellipsizeMode="tail">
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
            <Text variant="subhead" tone="textSecondary" numberOfLines={2} ellipsizeMode="tail">
              {foods}
            </Text>
          ) : null}
          {meal.flavorFinish ? (
            <Text variant="caption" tone="textTertiary" numberOfLines={1} ellipsizeMode="tail">
              {meal.flavorFinish}
            </Text>
          ) : null}
          {cookExtra ? (
            <Text variant="caption" tone="accent">
              {cookExtra}
            </Text>
          ) : null}
        </PressableScale>

        <View style={styles.footer}>
          <View style={styles.macros}>
            {timing ? (
              <View style={styles.timing}>
                <ClockIcon size={13} strokeWidth={2.25} color={color("textTertiary")} />
                <Text variant="caption" tone="textSecondary">
                  {timing}
                </Text>
              </View>
            ) : null}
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
              onPress={onRecipe}
              feedback="selection"
              hitSlop={CHIP_SLOP}
              style={[styles.swap, { backgroundColor: color("fill") }]}
            >
              <ChefHatIcon size={14} strokeWidth={2.25} color={color("text")} />
              <Text variant="subhead" style={styles.swapLabel} numberOfLines={1} ellipsizeMode="tail">
                {t("recipe.button")}
              </Text>
            </PressableScale>
            {onToggleStaple ? (
              <PressableScale
                accessibilityRole="button"
                accessibilityLabel={isStaple ? t("dietPlan.staplePinned") : t("dietPlan.pinStaple")}
                onPress={onToggleStaple}
                feedback="selection"
                hitSlop={CHIP_SLOP}
                style={[
                  styles.swap,
                  {
                    backgroundColor: color("fill"),
                    ...(isStaple ? { borderWidth: 1, borderColor: color("accent") } : {}),
                  },
                ]}
              >
                {isStaple ? (
                  <BookmarkCheckIcon size={14} strokeWidth={2.25} color={color("accent")} />
                ) : (
                  <BookmarkIcon size={14} strokeWidth={2.25} color={color("text")} />
                )}
              </PressableScale>
            ) : null}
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
                onPress={onSwap}
                feedback="selection"
                hitSlop={CHIP_SLOP}
                style={[styles.swap, { backgroundColor: color("fill") }]}
              >
                <ArrowLeftRightIcon size={14} strokeWidth={2.25} color={color("text")} />
                <Text variant="subhead" style={styles.swapLabel} numberOfLines={1} ellipsizeMode="tail">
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
  timing: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
  },
  // The day's main action: a full 48dp target, not a 28dp circle.
  checkTarget: {
    width: minTouch,
    height: minTouch,
    alignItems: "center",
    justifyContent: "center",
    marginTop: space.xs,
    marginStart: -(minTouch - CHECK) / 2,
  },
  check: {
    width: CHECK,
    height: CHECK,
    borderRadius: radius.full,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  body: {
    flex: 1,
    minWidth: 0,
    gap: space.sm,
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: space.md,
  },
  flex: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  right: {
    alignItems: "flex-end",
    flexShrink: 0,
    gap: 2,
    marginTop: space.lg,
  },
  footer: {
    gap: space.md,
  },
  opener: {
    gap: space.sm,
  },
  actions: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: space.sm,
  },
  macros: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    columnGap: space.md,
    rowGap: space.xs,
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
  // 36dp to the eye, 48dp to the finger (hitSlop): three full-height pills
  // per meal outweighed the meal itself.
  swap: {
    height: CHIP,
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
    paddingHorizontal: space.md,
    borderRadius: radius.full,
  },
  swapLabel: {
    fontWeight: "500",
  },
});
