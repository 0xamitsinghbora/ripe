import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { FlameIcon, TrophyIcon } from "lucide-react-native";
import SegmentedControl from "@/components/ui/SegmentedControl";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import { ScreenMain, ScreenMainScrollView, ScreenMainTitle } from "@/components/ui/screen/ScreenMain";
import { useProfile } from "@/lib/db/hooks";
import { addLocalDays } from "@/lib/progress/streaks";
import { useStreak, useWeeklyReport } from "@/lib/progress/useProgress";
import type { WeeklyReport } from "@/lib/progress/weeklyReport";
import { radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { formatWeight } from "@/lib/units/localization";
import { formatLocalDate } from "@/lib/units/temporal";

function Tile({ label, value, detail }: { label: string; value: string; detail?: string }) {
  return (
    <Surface padding="md" style={styles.tile}>
      <Text variant="caption" tone="textSecondary" numberOfLines={1}>
        {label}
      </Text>
      <Text variant="title2" numeric numberOfLines={1}>
        {value}
      </Text>
      {detail ? (
        <Text variant="caption" tone="textTertiary" numeric numberOfLines={2}>
          {detail}
        </Text>
      ) : null}
    </Surface>
  );
}

/** One sentence that sums the week up, picked from what stands out most. */
function useHeadline(report: WeeklyReport): string {
  if (report.daysLogged === 0) return "Nothing logged yet this week. One meal starts a streak.";
  if (report.daysLogged === report.daysElapsed && report.daysElapsed === 7) return "You logged every day. That's what moves the needle.";
  if (report.daysLogged > report.previousDaysLogged && report.previousDaysLogged > 0)
    return (report.daysLogged - report.previousDaysLogged) === 1 ? `You logged ${report.daysLogged - report.previousDaysLogged} more day than the week before.` : `You logged ${report.daysLogged - report.previousDaysLogged} more days than the week before.`;
  if (report.daysOnCalories >= Math.ceil(report.daysLogged / 2)) return "Most of your logged days were on target.";
  return "Every day you log makes your plan smarter.";
}

export default function WeeklyReportScreen() {
  const { color } = useColors();
  const { data } = useProfile();
  const thisWeek = "This week";
  const lastWeek = "Last week";
  const [selected, setSelected] = useState(thisWeek);
  const report = useWeeklyReport(selected === thisWeek ? 0 : 1);
  const streak = useStreak();
  const headline = useHeadline(report);

  const range = `${formatLocalDate(report.start, { month: "short", day: "numeric" })} – ${formatLocalDate(
    addLocalDays(report.end, -1),
    { month: "short", day: "numeric" },
  )}`;
  const weight =
    report.weightChangeKg === undefined
      ? "—"
      : `${report.weightChangeKg > 0 ? "+" : report.weightChangeKg < 0 ? "−" : ""}${formatWeight(
          Math.abs(report.weightChangeKg),
          data?.measurementSystem,
          true,
        )}`;

  const isEmptyWeek =
    report.daysLogged === 0 && report.workoutDays === 0 && report.weightChangeKg === undefined;

  return (
    <ScreenMain edges={[]}>
      <ScreenMainScrollView safeAreaProps={{ edges: ["left", "right", "bottom"] }}>
        <ScreenMainTitle description={range} />

        <SegmentedControl options={[thisWeek, lastWeek]} selectedOption={selected} onChange={setSelected} />

        <Surface style={styles.streak}>
          <View style={styles.streakPart}>
            <FlameIcon size={22} color={color("warning")} fill={streak.current > 0 ? color("warning") : "transparent"} />
            <View>
              <Text variant="title2" numeric>
                {streak.current === 1 ? `${streak.current} day` : `${streak.current} days`}
              </Text>
              <Text variant="caption" tone="textSecondary">
                {streak.isAtRisk ? "Log today to keep it" : "Current streak"}
              </Text>
            </View>
          </View>
          <View style={styles.streakPart}>
            <TrophyIcon size={20} strokeWidth={1.75} color={color("textSecondary")} />
            <View>
              <Text variant="headline" numeric>
                {streak.best === 1 ? `${streak.best} day` : `${streak.best} days`}
              </Text>
              <Text variant="caption" tone="textSecondary">
                Best streak
              </Text>
            </View>
          </View>
        </Surface>

        <Text variant="headline" style={styles.headline}>
          {headline}
        </Text>

        {/* An empty week is said once, in the headline: seven tiles of dashes and 0/0 said nothing. */}
        {isEmptyWeek ? null : (
        <View style={styles.grid}>
          <Tile
            label="Days logged"
            value={`${report.daysLogged}/${report.daysElapsed}`}
            detail={report.previousDaysLogged === 1 ? `${report.previousDaysLogged} day the week before` : `${report.previousDaysLogged} days the week before`}
          />
          <Tile
            label="Avg calories"
            value={report.avgCalories === undefined ? "—" : report.avgCalories.toLocaleString()}
            detail={`Target ${Math.round(report.targetCalories).toLocaleString()} kcal`}
          />
          <Tile
            label="Avg protein"
            value={report.avgProtein === undefined ? "—" : `${report.avgProtein} g`}
            detail={`Target ${Math.round(report.targetProtein)} g`}
          />
          <Tile
            label="Calories on target"
            value={`${report.daysOnCalories}/${report.daysLogged}`}
            detail="Within 10% of your target"
          />
          <Tile
            label="Protein goal hit"
            value={`${report.daysOnProtein}/${report.daysLogged}`}
          />
          <Tile label="Weight change" value={weight} />
          <Tile label="Workout days" value={String(report.workoutDays)} />
        </View>
        )}
      </ScreenMainScrollView>
    </ScreenMain>
  );
}

const styles = StyleSheet.create({
  streak: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: space.lg,
    borderRadius: radius.lg,
  },
  streakPart: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
  },
  headline: {
    marginTop: space.lg,
    marginBottom: space.md,
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: space.sm,
  },
  tile: {
    width: "48%",
    flexGrow: 1,
    gap: 2,
  },
});
