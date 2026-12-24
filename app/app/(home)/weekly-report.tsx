import { type Href, useRouter } from "expo-router";
import { CheckIcon, DumbbellIcon, HeartIcon, type LucideIcon } from "lucide-react-native";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import WeeklyOneThing from "@/components/progress/WeeklyOneThing";
import IconTile from "@/components/ui/IconTile";
import ListRow from "@/components/ui/ListRow";
import ListSection from "@/components/ui/ListSection";
import SegmentedControl from "@/components/ui/SegmentedControl";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import Title from "@/components/ui/Title";
import { ScreenMain, ScreenMainScrollView } from "@/components/ui/screen/ScreenMain";
import { useMealPlan, useProfile, useWorkoutPlan } from "@/lib/db/hooks";
import { useNotificationSettings } from "@/lib/notifications/notifications";
import { addLocalDays } from "@/lib/progress/streaks";
import { useWeeklyReport } from "@/lib/progress/useProgress";
import { weeklyHeadline } from "@/lib/progress/weeklyHeadline";
import { targetChangeNote, weeklyOneThing } from "@/lib/progress/weeklyInsight";
import { space, type FamilyKey } from "@/lib/ui/tokens";
import { formatWeight } from "@/lib/units/localization";
import { formatLocalDate } from "@/lib/units/temporal";
import { formatNumber } from "@/shared/math";

const THIS_WEEK = "This week";
const LAST_WEEK = "Last week";

function Fact({ family, icon, text, meta }: { family: FamilyKey; icon: LucideIcon; text: string; meta: string }) {
  return (
    <View style={styles.fact} accessible accessibilityLabel={`${text}. ${meta}`}>
      <IconTile family={family} icon={icon} size={40} />
      <View style={styles.grow}>
        <Text weight="700" numeric>
          {text}
        </Text>
        <Text variant="caption" tone="textSecondary" numeric>
          {meta}
        </Text>
      </View>
    </View>
  );
}

/** TD-19: how the week went, and the one thing worth changing. */
export default function WeeklyReportScreen() {
  const router = useRouter();
  const { data, targetHistory } = useProfile();
  const [selected, setSelected] = useState(THIS_WEEK);
  const report = useWeeklyReport(selected === THIS_WEEK ? 0 : 1);
  const mealPlan = useMealPlan();
  const workoutPlan = useWorkoutPlan();
  const { mealReminders } = useNotificationSettings();
  const [skipped, setSkipped] = useState<string>();

  const day = (at: number) => formatLocalDate(at, { day: "numeric", month: "long" });
  const range = `${day(report.start)} to ${day(addLocalDays(report.end, -1))}`;
  const plannedWorkoutDays = workoutPlan?.days.length;
  const insight = weeklyOneThing(report, {
    mealsPerDay: data?.mealsPerDay ?? mealPlan?.days[0]?.meals.length ?? 3,
    mealRemindersOn: mealReminders,
    plannedWorkoutDays,
  });
  const target = targetChangeNote(targetHistory ?? [], report, { goal: data?.goal, weightChangeKg: report.weightChangeKg });
  const insightKey = insight ? `${report.start}-${insight.kind}` : undefined;

  return (
    <ScreenMain edges={[]}>
      <ScreenMainScrollView safeAreaProps={{ edges: ["left", "right", "bottom"] }}>
        <View style={styles.stack}>
          <SegmentedControl options={[THIS_WEEK, LAST_WEEK]} selectedOption={selected} onChange={setSelected} />
          <View style={styles.head}>
            <Text variant="overline" tone="textSecondary">
              {range}
            </Text>
            <Title size="question">
              {weeklyHeadline(report, (kg) => formatWeight(kg, data?.measurementSystem, true))}
            </Title>
          </View>

          <Surface padding="lg" style={styles.facts}>
            {report.daysLogged > 0 ? (
              <>
                <Fact
                  family="fiber"
                  icon={CheckIcon}
                  text={`${report.daysOnCalories} of ${report.daysLogged} ${report.daysLogged === 1 ? "day" : "days"} on target`}
                  meta={`You logged food on ${report.daysLogged} of ${report.daysElapsed} days`}
                />
                <Fact
                  family="protein"
                  icon={HeartIcon}
                  text={`Protein averaged ${report.avgProtein ?? 0} g`}
                  meta={`Target ${Math.round(report.targetProtein)} g a day`}
                />
              </>
            ) : (
              <Text tone="textSecondary">No food logged. Log a meal, and your week adds up here.</Text>
            )}
            {report.workoutDays > 0 || plannedWorkoutDays ? (
              <Fact
                family="train"
                icon={DumbbellIcon}
                text={report.workoutDays === 1 ? "1 workout" : `${report.workoutDays} workouts`}
                meta={plannedWorkoutDays ? `${plannedWorkoutDays} planned a week` : "Each one counts"}
              />
            ) : null}
          </Surface>

          {insight && insightKey !== skipped ? (
            <WeeklyOneThing
              insight={insight}
              onSkip={() => {
                setSkipped(insightKey);
              }}
              onDone={(next) => {
                setSkipped(insightKey);
                if (next === "remake_meal_plan") router.push("/app/(mealPlan)/generate");
                if (next === "open_workout") router.navigate("/app/(tabs)/workout");
              }}
            />
          ) : null}

          {target ? (
            <Surface padding="lg" style={styles.target}>
              <View style={styles.row}>
                <Text weight="600">Target this week</Text>
                <Text variant="headline" weight="800" numeric>
                  {`${formatNumber(target.toKcal)} kcal`}
                </Text>
              </View>
              <Text variant="caption" tone="textSecondary">
                {target.text}
              </Text>
            </Surface>
          ) : null}

          <ListSection>
            <ListRow
              title="52-week summary"
              subtitle="All weeks side by side with steps, sleep & waist"
              onPress={() => {
                router.push("/app/(home)/weekly-summary" as Href);
              }}
            />
          </ListSection>
        </View>
      </ScreenMainScrollView>
    </ScreenMain>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 14 },
  head: { gap: space.xs, paddingVertical: space.sm },
  facts: { gap: space.lg },
  fact: { flexDirection: "row", alignItems: "center", gap: space.md },
  grow: { flex: 1, minWidth: 0 },
  target: { gap: space.sm },
  row: { flexDirection: "row", flexWrap: "wrap", alignItems: "baseline", justifyContent: "space-between", gap: space.sm },
});
