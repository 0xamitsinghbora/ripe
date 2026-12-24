import { memo } from "react";
import { StyleSheet, View } from "react-native";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import { space } from "@/lib/ui/tokens";
import { formatMeasurement, formatWeight } from "@/lib/units/localization";
import { formatLocalDate } from "@/lib/units/temporal";
import type { MeasurementSystem } from "@/shared/domain";
import { formatInteger } from "@/shared/math";
import type { WeeklySummaryRow as RowData } from "@/shared/progress/weeklySummary";

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.metric}>
      <Text variant="caption" tone="textTertiary" numberOfLines={1}>
        {label}
      </Text>
      <Text variant="subhead" weight="700" numeric numberOfLines={1}>
        {value}
      </Text>
    </View>
  );
}

const fmtDate = (at: number) => formatLocalDate(at, { day: "numeric", month: "short" });

/** One compact row in the 52-week Fitness OS summary list. */
function WeeklySummaryRow({
  row,
  system,
}: {
  row: RowData;
  system: MeasurementSystem | undefined;
}) {
  const fmtW = (v: number | undefined) => (v === undefined ? "—" : formatWeight(v, system, true));
  const fmtM = (v: number | undefined) => (v === undefined ? "—" : formatMeasurement(v, system));

  return (
    <Surface padding="md" style={styles.card}>
      <View style={styles.head}>
        <Text weight="800" numeric>
          {`Week ${row.weekNumber}`}
        </Text>
        <Text variant="caption" tone="textSecondary">
          {`${fmtDate(row.start)} – ${fmtDate(row.end)}`}
        </Text>
      </View>

      <View style={styles.grid}>
        <Metric label="Avg weight" value={fmtW(row.avgWeightKg)} />
        <Metric label="Calories" value={row.avgCalories === undefined ? "—" : formatInteger(row.avgCalories)} />
        <Metric label="Protein" value={row.avgProtein === undefined ? "—" : `${row.avgProtein} g`} />
        <Metric label="Workouts" value={String(row.workouts)} />
      </View>

      <View style={styles.grid}>
        <Metric label="Steps" value={row.avgSteps === undefined ? "—" : formatInteger(row.avgSteps)} />
        <Metric label="Sleep" value={row.avgSleepHours === undefined ? "—" : `${row.avgSleepHours.toFixed(1)} h`} />
        <Metric label="Upper waist" value={fmtM(row.upperWaistCm)} />
        <Metric label="Lower waist" value={fmtM(row.lowerWaistCm)} />
      </View>

      {row.avgStress !== undefined ? (
        <Text variant="caption" tone="textSecondary" numeric>
          {`Avg stress: ${row.avgStress.toFixed(1)} / 5`}
        </Text>
      ) : null}
    </Surface>
  );
}

export default memo(WeeklySummaryRow);

const styles = StyleSheet.create({
  card: { gap: space.sm },
  head: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "baseline",
    justifyContent: "space-between",
    gap: space.sm,
  },
  grid: { flexDirection: "row", gap: space.xs },
  metric: { flex: 1, minWidth: 0, gap: 1 },
});
