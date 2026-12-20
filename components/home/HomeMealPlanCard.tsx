import { useRouter } from "expo-router";
import { StyleSheet, View } from "react-native";
import { mealSlot } from "@/components/meal/mealSlot";
import { eatPlanMealWithFeedback } from "@/components/mealPlan/eatPlanMeal";
import Button from "@/components/ui/Button";
import IconTile from "@/components/ui/IconTile";
import PressableScale from "@/components/ui/PressableScale";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import { useAllMeals, useMealPlan, useMealsOfDay, usePlanDay, useProfile } from "@/lib/db/hooks";
import { planTargets, todayPortions } from "@/lib/mealPlan/dayPortions";
import { dayKey, nextPlanMealIndex, planDayFor, planMealKey } from "@/lib/mealPlan/planDay";
import planMealLabel from "@/lib/mealPlan/planMealLabel";
import { dayOf } from "@/lib/progress/streaks";
import { space } from "@/lib/ui/tokens";
import { dayRollover } from "@/shared/domain";
import type { DietPlanMeal } from "@/shared/plans";
import { formatInteger } from "@/shared/math";

export type NextPlanMeal = {
  meal: DietPlanMeal;
  key: string;
  slot: string;
};

/**
 * The first of the day's planned meals not yet eaten, skipped, or logged some
 * other way (a lunch logged by photo covers the planned lunch). Null without a
 * plan or once the day's plan is done. Only for today: portions follow today's log.
 */
export function useNextPlanMeal(date: Date): NextPlanMeal | null {
  const plan = useMealPlan();
  const { data, targets } = useProfile();
  const rollover = dayRollover(data);
  const logged = useAllMeals();
  const dayLog = usePlanDay(dayKey(date));
  const loggedOnDay = useMealsOfDay(dayOf(date.getTime(), rollover));
  if (!plan) return null;
  const day = planDayFor(plan, date);
  const index = nextPlanMealIndex(day.meals, dayLog, loggedOnDay);
  if (index < 0) return null;
  // The portion that fits what's logged already, as the Food tab shows it.
  const { meals } = todayPortions({ meals: day.meals, log: dayLog, logged, targets: planTargets(plan, targets), today: date });
  const meal = meals[index];
  return { meal, key: planMealKey(meal, index), slot: planMealLabel(meal, index, rollover) };
}

/** The plan's next meal, logged in one tap. The rest of the card opens the day in Food. */
export default function HomeMealPlanCard({ next }: { next: NextPlanMeal }) {
  const router = useRouter();
  const { meal, key, slot } = next;
  const look = mealSlot(meal.mealType);
  const kcal = `${formatInteger(meal.totalCalories)} kcal`;

  return (
    <Surface padding="none" style={styles.card}>
      <PressableScale
        scaleTo={0.99}
        accessibilityRole="button"
        accessibilityLabel={`Up next, ${slot}: ${meal.name}, ${kcal}, from your plan`}
        accessibilityHint="Opens today's meals"
        onPress={() => {
          router.navigate("/app/(tabs)/diet");
        }}
        style={styles.body}
      >
        <IconTile family={look.family} icon={look.icon} size={52} />
        <View style={styles.text}>
          <Text variant="overline" tone="textSecondary" numberOfLines={2}>
            {`Up next · ${slot}`}
          </Text>
          <Text weight="700" numberOfLines={2}>
            {meal.name}
          </Text>
          <Text variant="caption" tone="textSecondary" numeric>
            {`${kcal} · planned`}
          </Text>
        </View>
      </PressableScale>
      <Button
        size="sm"
        accessibilityLabel={`Log ${meal.name}`}
        onPress={() => {
          eatPlanMealWithFeedback(key, meal);
        }}
      >
        Log it
      </Button>
    </Surface>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: "row", alignItems: "center", gap: space.md, padding: 14 },
  body: { flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: space.md },
  text: { flex: 1, minWidth: 0, gap: 2 },
});
