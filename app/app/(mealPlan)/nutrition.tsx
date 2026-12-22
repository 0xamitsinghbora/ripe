import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { ActivityIcon } from "lucide-react-native";
import { useMemo } from "react";
import { StyleSheet, View } from "react-native";
import EmptyMealPlan from "@/components/mealPlan/EmptyMealPlan";
import Nutrients from "@/components/nutrients/Nutrients";
import BarWeek from "@/components/ui/BarWeek";
import ListRow from "@/components/ui/ListRow";
import ListSection from "@/components/ui/ListSection";
import { ScreenMain, ScreenMainScrollView } from "@/components/ui/screen/ScreenMain";
import Surface from "@/components/ui/Surface";
import Switch from "@/components/ui/Switch";
import Text from "@/components/ui/Text";
import { useMealPlan, useProfile } from "@/lib/db/hooks";
import { updateProfileData } from "@/lib/db/repositories/profileRepository";
import planDayTotals from "@/lib/mealPlan/planDayTotals";
import { fiberNote, planCostNote, planWeek } from "@/lib/mealPlan/planWeek";
import usePlanNotes from "@/lib/mealPlan/usePlanNotes";
import { space } from "@/lib/ui/tokens";
import { maternityOf } from "@/shared/domain";
import { calorieFloor } from "@/shared/nutrition/computeCalorieTarget";
import { weekdayHoldKcal } from "@/shared/nutrition/dayTargets";
import macrosToKcal from "@/shared/nutrition/macrosToKcal";
import type { DietPlan } from "@/shared/plans";

/** FD-15: what the plan adds up to. `?view=nutrients` lists today's nutrients one by one. */
export default function PlanNutritionScreen() {
  const plan = useMealPlan();
  const { view } = useLocalSearchParams<{ view?: string }>();
  return (
    <ScreenMain edges={[]}>
      {!plan ? <EmptyMealPlan icon={ActivityIcon} /> : view === "nutrients" ? <TodayNutrients plan={plan} /> : <PlanWeek plan={plan} />}
    </ScreenMain>
  );
}

function PlanWeek({ plan }: { plan: DietPlan }) {
  const router = useRouter();
  const { data } = useProfile();
  const week = useMemo(() => planWeek(plan, (meals) => planDayTotals(meals).totalMicros.fiber), [plan]);
  const { notes, fiberGoal } = usePlanNotes(plan);
  const cost = planCostNote(plan.budgetAnalysis?.estimatedMonthlyTotal);
  const isBanked = plan.weekendBankingApplied === true;
  const held = weekdayHoldKcal(plan.targetMacros ? macrosToKcal(plan.targetMacros) : 0, calorieFloor(data?.sex ?? "female"));
  const wantsBanking = data?.weekendBanking === true;
  const banking =
    wantsBanking === isBanked ? (isBanked ? "On Saturday" : "Off") : `${wantsBanking ? "Starts" : "Stops"} with your next plan`;
  const tiles = [
    { label: "Protein", family: "protein", grams: week.macros.protein },
    { label: "Carbs", family: "carbs", grams: week.macros.carbs },
    { label: "Fat", family: "fat", grams: week.macros.fat },
  ] as const;

  return (
    <ScreenMainScrollView safeAreaProps={{ edges: ["left", "right", "bottom"], style: styles.content }}>
      <Surface style={styles.chart}>
        <View>
          <Text weight="700" accessibilityRole="header">
            Base plan per day
          </Text>
          <Text variant="caption" tone="textSecondary">
            Before logged swaps or festival banking
          </Text>
        </View>
        <BarWeek title="Planned calories" days={week.days} highlightIndex={new Date().getDay()} />
        {isBanked ? (
          <Text variant="subhead" weight="500" tone="textSecondary">
            {held > 0
              ? `${held} kcal less on weekdays, so Saturday can have ${held * 5} more. The week adds up the same.`
              : "Your target is as low as we go, so no day gives up calories for Saturday."}
          </Text>
        ) : null}
      </Surface>

      <View style={styles.group}>
        <Text variant="overline" tone="textSecondary" style={styles.heading}>
          On average, a day has
        </Text>
        <View style={styles.tiles}>
          {tiles.map((tile) => (
            <Surface key={tile.label} padding="md" tint={tile.family} style={styles.tile}>
              <Text variant="headline" weight="800" numeric>
                {`${tile.grams} g`}
              </Text>
              <Text variant="caption">{tile.label}</Text>
            </Surface>
          ))}
        </View>
      </View>

      <ListSection>
        {maternityOf(data) ? null : (
          <ListRow
            title="Save room for Saturday"
            subtitle={banking}
            trailing={
              <Switch
                value={wantsBanking}
                disabled={!data}
                accessibilityLabel="Save room for Saturday"
                onValueChange={(weekendBanking) => {
                  if (data) updateProfileData({ ...data, weekendBanking });
                }}
              />
            }
          />
        )}
        <ListRow title="Fibre" subtitle={fiberNote(week.fiber, fiberGoal)} />
        {cost ? <ListRow title="Cost" subtitle={cost} /> : null}
        <ListRow
          title="Vitamins and minerals"
          subtitle="What today's meals have"
          onPress={() => {
            router.push({ pathname: "/app/(mealPlan)/nutrition", params: { view: "nutrients" } });
          }}
        />
      </ListSection>

      {notes.length > 0 ? (
        <View style={styles.notes}>
          {notes.map((note) => (
            <Surface key={note.text} tint={note.isWarning ? "carbs" : undefined} padding="md">
              <Text variant="subhead" weight="500">
                {note.text}
              </Text>
            </Surface>
          ))}
        </View>
      ) : null}
    </ScreenMainScrollView>
  );
}

function TodayNutrients({ plan }: { plan: DietPlan }) {
  const { nutrients, targets } = usePlanNotes(plan);
  return (
    <>
      <Stack.Screen options={{ title: "Today's meals" }} />
      <Nutrients nutrients={nutrients} targets={targets} period="day" />
    </>
  );
}

const styles = StyleSheet.create({
  content: { paddingTop: space.sm, gap: space["2xl"] },
  chart: { gap: space.lg },
  group: { gap: space.sm },
  heading: { paddingHorizontal: space.xs },
  tiles: { flexDirection: "row", gap: space.sm },
  tile: { flex: 1, minWidth: 0 },
  notes: { gap: space.sm },
});
