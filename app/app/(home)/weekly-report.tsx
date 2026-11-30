import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { FlameIcon, TrophyIcon } from "lucide-react-native";
import SegmentedControl from "@/components/ui/SegmentedControl";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import {
  ScreenHeader,
  ScreenHeaderBackButton,
  ScreenHeaderTitle,
} from "@/components/ui/screen/ScreenHeader";
import { ScreenMain, ScreenMainScrollView, ScreenMainTitle } from "@/components/ui/screen/ScreenMain";
import { useProfile } from "@/lib/db/hooks";
import useScrollY from "@/lib/hooks/reanimated/useScrollY";
import { useTranslation } from "@/lib/i18n";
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
  const { t } = useTranslation();
  if (report.daysLogged === 0) return t("weeklyReport.headline.empty");
  if (report.daysLogged === report.daysElapsed && report.daysElapsed === 7) return t("weeklyReport.headline.perfect");
  if (report.daysLogged > report.previousDaysLogged && report.previousDaysLogged > 0)
    return t("weeklyReport.headline.better", { count: report.daysLogged - report.previousDaysLogged });
  if (report.daysOnCalories >= Math.ceil(report.daysLogged / 2)) return t("weeklyReport.headline.onTarget");
  return t("weeklyReport.headline.keepGoing");
}

export default function WeeklyReportScreen() {
  const { t } = useTranslation();
  const { color } = useColors();
  const { scrollY, onScroll } = useScrollY();
  const { data } = useProfile();
  const thisWeek = t("weeklyReport.thisWeek");
  const lastWeek = t("weeklyReport.lastWeek");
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

  return (
    <ScreenMain edges={[]}>
      <ScreenHeader scrollY={scrollY}>
        <ScreenHeaderBackButton />
        <ScreenHeaderTitle revealOnScroll title={t("weeklyReport.title")} />
      </ScreenHeader>
      <ScreenMainScrollView scrollViewProps={{ onScroll }} safeAreaProps={{ edges: ["left", "right"] }}>
        <ScreenMainTitle title={t("weeklyReport.title")} description={range} />

        <SegmentedControl options={[thisWeek, lastWeek]} selectedOption={selected} onChange={setSelected} />

        <Surface style={styles.streak}>
          <View style={styles.streakPart}>
            <FlameIcon size={22} color={color("warning")} fill={streak.current > 0 ? color("warning") : "transparent"} />
            <View>
              <Text variant="title2" numeric>
                {t("streak.days", { count: streak.current })}
              </Text>
              <Text variant="caption" tone="textSecondary">
                {streak.isAtRisk ? t("streak.atRisk") : t("streak.current")}
              </Text>
            </View>
          </View>
          <View style={styles.streakPart}>
            <TrophyIcon size={20} strokeWidth={1.75} color={color("textSecondary")} />
            <View>
              <Text variant="headline" numeric>
                {t("streak.days", { count: streak.best })}
              </Text>
              <Text variant="caption" tone="textSecondary">
                {t("streak.best")}
              </Text>
            </View>
          </View>
        </Surface>

        <Text variant="headline" style={styles.headline}>
          {headline}
        </Text>

        <View style={styles.grid}>
          <Tile
            label={t("weeklyReport.daysLogged")}
            value={`${report.daysLogged}/${report.daysElapsed}`}
            detail={t("weeklyReport.previous", { count: report.previousDaysLogged })}
          />
          <Tile
            label={t("weeklyReport.avgCalories")}
            value={report.avgCalories === undefined ? "—" : report.avgCalories.toLocaleString()}
            detail={t("weeklyReport.target", { value: `${Math.round(report.targetCalories).toLocaleString()} kcal` })}
          />
          <Tile
            label={t("weeklyReport.avgProtein")}
            value={report.avgProtein === undefined ? "—" : `${report.avgProtein} g`}
            detail={t("weeklyReport.target", { value: `${Math.round(report.targetProtein)} g` })}
          />
          <Tile
            label={t("weeklyReport.onTarget")}
            value={`${report.daysOnCalories}/${report.daysLogged}`}
            detail={t("weeklyReport.onTargetDetail")}
          />
          <Tile
            label={t("weeklyReport.proteinHit")}
            value={`${report.daysOnProtein}/${report.daysLogged}`}
          />
          <Tile label={t("weeklyReport.weight")} value={weight} />
          <Tile label={t("weeklyReport.workouts")} value={String(report.workoutDays)} />
        </View>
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
