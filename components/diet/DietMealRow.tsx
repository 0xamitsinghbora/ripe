import { ArrowLeftRightIcon, CheckIcon, XIcon } from "lucide-react-native";
import { memo } from "react";
import { StyleSheet, View } from "react-native";
import Animated from "react-native-reanimated";
import { mealSlot } from "@/components/meal/mealSlot";
import IconTile from "@/components/ui/IconTile";
import PressableScale from "@/components/ui/PressableScale";
import Text from "@/components/ui/Text";
import { useProfile } from "@/lib/db/hooks";
import { formatAmount } from "@/lib/food/formatAmount";
import { planMealMeta } from "@/lib/mealPlan/foodTab";
import planMealLabel from "@/lib/mealPlan/planMealLabel";
import useFoodName from "@/lib/mealPlan/useFoodName";
import { popIn } from "@/lib/ui/motion";
import { minTouch, radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { dayRollover } from "@/shared/domain";
import type { DietPlanMeal, PlanMealStatus } from "@/shared/plans";

type DietMealRowStatus = PlanMealStatus["status"] | "logged";

type Props = {
  meal: DietPlanMeal;
  index: number;
  status?: DietMealRowStatus;
  /** Shown instead of the planned meal name/kcal when covered by a self-logged meal. */
  loggedOverride?: { name?: string; calories: number };
  /** Marks it eaten; absent on a day other than today, which can't be marked. */
  onEat?: () => void;
  /** Takes the mark back off (and the meal out of the log, if eaten). Only for today. */
  onUndo?: () => void;
  onSwap: () => void;
  /** Opens how to cook it, or the logged meal when covered by a self-logged entry. */
  onRecipe: () => void;
};

const COOK_BY_LABELS: Record<string, string> = {
  family: "made by family",
  cook: "made by your cook",
  mess: "from the mess",
  tiffin: "from your tiffin",
};

/** FD-07: one planned meal. Tap to see how to cook it; swap it, or tick it once eaten. */
function DietMealRowBase({ meal, index, status, loggedOverride, onEat, onUndo, onSwap, onRecipe }: Props) {
  const { color } = useColors();
  const foodName = useFoodName();
  const { data } = useProfile();
  const slot = planMealLabel(meal, index, dayRollover(data));
  const isDiningOut = data?.travel?.active === true && data.travel.foodSetup === "dining_out";
  const timing = isDiningOut
    ? "eating out"
    : meal.cook
      ? (COOK_BY_LABELS[meal.cook] ?? meal.cook)
      : meal.minutes
        ? `${Math.max(meal.minutes.total, meal.minutes.active)} min`
        : undefined;
  const isLogged = status === "logged";
  const isEaten = status === "eaten" || isLogged;
  const displayName = isLogged && loggedOverride?.name ? loggedOverride.name : meal.name;
  const displayCalories = isLogged && loggedOverride ? loggedOverride.calories : meal.totalCalories;
  const statusLabel = isLogged ? "logged" : status === "eaten" ? "eaten" : status === "skipped" ? "skipped" : undefined;
  const meta = planMealMeta(slot, { totalCalories: displayCalories }, statusLabel ?? timing);
  const cookExtra = status
    ? ""
    : (meal.cookExtra ?? [])
        .map((x) => `Cook ${formatAmount(x.name, x.grams)} extra ${foodName(x.name)} for tomorrow's lunch`)
        .join(" · ");
  const onCheck = isLogged ? undefined : status ? onUndo : onEat;
  const rowLabel = isLogged
    ? `View logged meal: ${displayName}, ${meta}`
    : `${isDiningOut ? "Ordering guide" : "How to cook"}: ${displayName}, ${meta}`;

  return (
    <View style={styles.row}>
      <PressableScale
        onPress={onRecipe}
        feedback="selection"
        scaleTo={0.99}
        accessibilityRole="button"
        accessibilityLabel={rowLabel}
        style={styles.body}
      >
        <IconTile {...mealSlot(meal.mealType)} />
        <View style={styles.text}>
          <Text variant="caption" tone="textSecondary" numeric>
            {meta}
          </Text>
          <Text weight="600" tone={status ? "textSecondary" : "text"} numberOfLines={2}>
            {displayName}
          </Text>
          {cookExtra ? (
            <Text variant="caption" tone="textSecondary">
              {cookExtra}
            </Text>
          ) : null}
        </View>
      </PressableScale>
      {status ? null : (
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel={`Swap: ${meal.name}`}
          onPress={onSwap}
          feedback="selection"
          style={styles.action}
        >
          <ArrowLeftRightIcon size={18} strokeWidth={2} color={color("textSecondary")} />
        </PressableScale>
      )}
      {onCheck || status ? (
        <PressableScale
          disabled={!onCheck}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: isEaten, disabled: !onCheck }}
          accessibilityLabel={
            isLogged ? `${displayName}, already logged` : status ? `Undo ${meal.name}` : `Mark ${meal.name} as eaten`
          }
          onPress={onCheck}
          style={styles.action}
        >
          <View
            style={[
              styles.check,
              status
                ? { backgroundColor: color(isEaten ? "accent" : "fill"), borderColor: color(isEaten ? "accent" : "fill") }
                : { borderColor: color("textTertiary") },
            ]}
          >
            {status ? (
              <Animated.View entering={popIn}>
                {isEaten ? (
                  <CheckIcon size={16} strokeWidth={3} color={color("onAccent")} />
                ) : (
                  <XIcon size={16} strokeWidth={2.5} color={color("textSecondary")} />
                )}
              </Animated.View>
            ) : null}
          </View>
        </PressableScale>
      ) : null}
    </View>
  );
}

const DietMealRow = memo(DietMealRowBase);
export default DietMealRow;

const styles = StyleSheet.create({
  row: { minHeight: 72, flexDirection: "row", alignItems: "center", paddingEnd: space.xs },
  body: { flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: space.md, padding: space.md, paddingEnd: space.xs },
  text: { flex: 1, minWidth: 0, gap: 2 },
  action: { width: 40, height: minTouch, alignItems: "center", justifyContent: "center" },
  check: { width: 26, height: 26, borderWidth: 2, borderRadius: radius.full, alignItems: "center", justifyContent: "center" },
});
