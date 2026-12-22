import { Stack } from "expo-router";
import { useMemo } from "react";
import { StyleSheet, View } from "react-native";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import { ScreenMain, ScreenMainScrollView } from "@/components/ui/screen/ScreenMain";
import { useProfile } from "@/lib/db/hooks";
import { getProfileAdaptation } from "@/lib/nutrition/adaptation";
import { nutrientGroups } from "@/lib/nutrition/nutrientRows";
import { withCalories } from "@/lib/nutrition/rebalanceMacros";
import { useDayCalorieTarget } from "@/lib/nutrition/useDayCalorieTarget";
import { space } from "@/lib/ui/tokens";
import type { Nutrients } from "@/shared/domain";
import NutrientSection from "./NutrientSection";
import { formatInteger } from "@/shared/math";

type Props = {
  title: string;
  /** "This meal" or "This food". */
  what: string;
  calories: number;
  nutrients?: Nutrients;
  /** Epoch ms for the meal's day so daily % respects festival/craving/pause adjustments. */
  day?: number;
};

/** Everything known about one meal or one food, against the day's targets. */
export default function MealNutrients({ title, what, calories, nutrients, day }: Props) {
  const profile = useProfile();
  const dayTarget = useDayCalorieTarget(day ?? Date.now());
  const adjustedKcal = Math.round(dayTarget.calories);
  const targets =
    adjustedKcal > 0 && adjustedKcal !== Math.round(profile.targets.calories)
      ? withCalories(profile.targets, adjustedKcal)
      : profile.targets;
  const fiber = getProfileAdaptation(profile, [])?.fiberBand.min;
  const groups = useMemo(
    () =>
      nutrients &&
      nutrientGroups(nutrients, { protein: targets.protein, carbs: targets.carbs, fat: targets.fat, fiber }),
    [nutrients, targets, fiber],
  );
  const share = targets.calories > 0 ? Math.round((calories / targets.calories) * 100) : undefined;

  return (
    <ScreenMain edges={[]}>
      <Stack.Screen options={{ title }} />
      <ScreenMainScrollView safeAreaProps={{ edges: ["left", "right", "bottom"] }}>
        <View style={styles.stack}>
          <Surface padding="lg" style={styles.top}>
            <View>
              <Text variant="caption" tone="textSecondary">
                {what}
              </Text>
              <Text variant="title1" weight="800" numeric>
                {`${formatInteger(calories)} kcal`}
              </Text>
            </View>
            {share === undefined ? null : (
              <Text variant="caption" tone="textSecondary" numeric>
                {`${share}% of your day`}
              </Text>
            )}
          </Surface>
          {groups ? (
            <>
              <NutrientSection title="Main" rows={groups.main} />
              <NutrientSection title="Watch" rows={groups.watch} />
              <NutrientSection title="Vitamins and minerals" rows={groups.small} />
              <NutrientSection title="In detail" rows={groups.rest} />
            </>
          ) : null}
          <Text variant="caption" tone="textSecondary">
            {groups?.main.length ? "Only what our food tables measure is listed." : "Only the calories are known."}
          </Text>
        </View>
      </ScreenMainScrollView>
    </ScreenMain>
  );
}

const styles = StyleSheet.create({
  stack: { gap: space.lg },
  top: { flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", gap: space.md },
});
