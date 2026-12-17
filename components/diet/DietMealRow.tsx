import { StyleSheet, View } from "react-native";
import planMealLabel from "@/lib/mealPlan/planMealLabel";
import { ArrowLeftRightIcon, CheckIcon, XIcon } from "lucide-react-native";
import Animated from "react-native-reanimated";
import { popIn } from "@/lib/ui/motion";
import PressableScale from "../ui/PressableScale";
import Text from "../ui/Text";
import type { DietPlanMeal, PlanMealStatus } from "@/shared/plans";
import { minTouch, radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import useFoodName from "@/lib/mealPlan/useFoodName";
import { formatAmount } from "@/lib/food/formatAmount";
import { useProfile } from "@/lib/db/hooks";
import { dayRollover } from "@/shared/domain";
import { formatMealSummary } from "@/lib/meal/mealTypes";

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
  /** Opens how to cook it: the foods with grams, steps, saving and pinning. */
  onRecipe: () => void;
};

/** The circle drawn; the whole 48dp square around it takes the tap. */
const CHECK = 32;

/**
 * One planned meal in the day's list. Ahead of you: a check circle, the
 * slot and time, the name, then kcal and protein, with a quiet swap icon at the
 * end. Foods, grams, steps and pinning live in the recipe the row opens. Once
 * eaten (or skipped), it folds to slot, name and kcal: done is done.
 */
const COOK_BY_LABELS: Record<string, string> = {
  family: "Made by family",
  cook: "Made by your cook",
  mess: "From the mess or canteen",
  tiffin: "From your tiffin service",
};

export default function DietMealRow({ meal, index, status, onEat, onUndo, onSwap, onRecipe }: Props) {
  const { color } = useColors();
  const foodName = useFoodName();
  const profileData = useProfile().data;
  const rollover = dayRollover(profileData);
  const slot = planMealLabel(meal, index, rollover);

  const eaten = status === "eaten";
  const skipped = status === "skipped";
  const done = status !== undefined;
  const macros = meal.totalMacros;
  const isDiningOut =
    profileData?.travel?.active === true &&
    profileData.travel.foodSetup === "dining_out";
  // Who makes it, or how long until it's ready; the
  // hands-on split is in the recipe.
  const timing = meal.cook
    ? meal.cook === "mess" && isDiningOut
      ? "Hotel / dining out"
      : (COOK_BY_LABELS[meal.cook] ?? meal.cook)
    : isDiningOut
      ? "Hotel / dining out"
      : meal.minutes
        ? `${Math.max(meal.minutes.total, meal.minutes.active)} min`
        : undefined;
  // Tonight's dinner, cooked extra for tomorrow's lunch box.
  const cookExtra = (meal.cookExtra ?? [])
    .map((x) => `Cook ${formatAmount(x.name, x.grams)} extra ${foodName(x.name)} for tomorrow's lunch`)
    .join(" · ");

  const check = onEat ? (
    <PressableScale
      accessibilityRole="checkbox"
      accessibilityState={{ checked: eaten }}
      accessibilityLabel={status ? `Undo ${meal.name}` : `Mark ${meal.name} as eaten`}
      onPress={status ? onUndo : onEat}
      style={styles.checkTarget}
    >
      <View
        style={[
          styles.check,
          eaten
            ? { backgroundColor: color("success"), borderColor: color("success") }
            : skipped
              ? { backgroundColor: color("fill"), borderColor: color("fill") }
              : { borderColor: color("textTertiary") },
        ]}
      >
        {status ? (
          <Animated.View entering={popIn}>
            {eaten ? (
              <CheckIcon size={18} strokeWidth={3} color={color("onColor")} />
            ) : (
              <XIcon size={16} strokeWidth={2.5} color={color("textSecondary")} />
            )}
          </Animated.View>
        ) : null}
      </View>
    </PressableScale>
  ) : null;

  const kcal = (
    <Text variant="headline" numeric tone={done ? "textSecondary" : "text"}>
      {meal.totalCalories}
      <Text variant="caption" tone="textTertiary">
        {" kcal"}
      </Text>
    </Text>
  );

  if (done) {
    return (
      <View style={[styles.row, styles.folded]}>
        {check}
        <PressableScale
          onPress={onRecipe}
          feedback="selection"
          accessibilityRole="button"
          accessibilityLabel={`${isDiningOut ? "Ordering guide" : "How to cook"}: ${meal.name}`}
          style={styles.foldedBody}
        >
          <View style={styles.flex}>
            <Text variant="caption" tone="textTertiary" numberOfLines={1}>
              {`${slot} · ${eaten ? "Eaten" : "Skipped"}`}
            </Text>
            <Text variant="body" tone="textSecondary" numberOfLines={1} ellipsizeMode="tail">
              {meal.name}
            </Text>
          </View>
          {kcal}
        </PressableScale>
      </View>
    );
  }

  const protein = Math.round(macros?.protein ?? 0);

  return (
    <View style={styles.row}>
      {check}
      <PressableScale
        onPress={onRecipe}
        feedback="selection"
        scaleTo={0.99}
        accessibilityRole="button"
        accessibilityLabel={`${isDiningOut ? "Ordering guide" : "How to cook"}: ${slot}, ${meal.name}, ${formatMealSummary(meal.totalCalories, protein)}${timing ? `, ${timing}` : ""}`}
        style={styles.body}
      >
        <Text variant="overline" tone="accent" numberOfLines={1}>
          {slot}
          {timing ? (
            <Text variant="overline" tone="textTertiary">
              {` · ${timing}`}
            </Text>
          ) : null}
        </Text>
        <Text variant="body" weight="500" numberOfLines={2} ellipsizeMode="tail">
          {meal.name}
        </Text>
        {/* The same two numbers, said the same way, as the next meal on Today. */}
        <Text variant="subhead" tone="textTertiary" numeric numberOfLines={1} ellipsizeMode="tail">
          <Text variant="subhead" weight="600" numeric>
            {meal.totalCalories.toLocaleString()}
          </Text>
          {" kcal, "}
          <Text variant="subhead" weight="600" numeric>
            {protein}
          </Text>
          {` g protein`}
        </Text>
        {cookExtra ? (
          <Text variant="caption" tone="accent" numberOfLines={2}>
            {cookExtra}
          </Text>
        ) : null}
      </PressableScale>
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel={`Swap: ${meal.name}`}
        onPress={onSwap}
        feedback="selection"
        style={styles.swap}
      >
        <ArrowLeftRightIcon size={18} strokeWidth={2} color={color("textTertiary")} />
      </PressableScale>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: space.sm,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
  },
  folded: {
    alignItems: "center",
    paddingVertical: space.sm,
  },
  // The day's main action: a full 48dp target around a 32dp circle.
  checkTarget: {
    width: minTouch,
    height: minTouch,
    alignItems: "center",
    justifyContent: "center",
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
    gap: 3,
  },
  foldedBody: {
    flex: 1,
    minWidth: 0,
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
  },
  flex: {
    flex: 1,
    minWidth: 0,
  },
  // A quiet icon in a full 48dp target, centred on the row.
  swap: {
    width: minTouch,
    height: minTouch,
    alignItems: "center",
    justifyContent: "center",
    alignSelf: "center",
    marginEnd: -space.sm,
  },
});
