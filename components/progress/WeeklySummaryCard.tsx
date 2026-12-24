import { memo } from "react";
import { StyleSheet, View } from "react-native";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import { space } from "@/lib/ui/tokens";
import { formatMeasurement, formatWeight } from "@/lib/units/localization";
import type { MeasurementSystem } from "@/shared/domain";
import type { WaistSiteSummary, WeeklySummaryResult } from "@/shared/progress/weeklySummary";

function WaistRow({
  label,
  site,
  system,
}: {
  label: string;
  site: WaistSiteSummary;
  system: MeasurementSystem | undefined;
}) {
  const fmt = (cm: number | undefined) => (cm === undefined ? "—" : formatMeasurement(cm, system));
  const change =
    site.change === undefined
      ? "—"
      : `${site.change === 0 ? "0" : `${site.change < 0 ? "−" : "+"}${Math.abs(system === "imperial" ? Math.round((site.change / 2.54) * 10) / 10 : site.change)}`} ${system === "imperial" ? "in" : "cm"}`;

  return (
    <View style={styles.waistRow}>
      <Text variant="caption" weight="700" tone="textSecondary" style={styles.waistLabel}>
        {label}
      </Text>
      <Text variant="caption" numeric style={styles.cell}>
        {fmt(site.start)}
      </Text>
      <Text variant="caption" numeric style={styles.cell}>
        {fmt(site.now)}
      </Text>
      <Text variant="caption" weight="700" numeric style={styles.cell}>
        {change}
      </Text>
    </View>
  );
}

/** Top Fitness OS scorecard mirroring the Progress sheet summary block. */
function WeeklySummaryCard({
  summary,
  system,
}: {
  summary: WeeklySummaryResult;
  system: MeasurementSystem | undefined;
}) {
  const fmtW = (kg: number | undefined) => (kg === undefined ? "—" : formatWeight(kg, system, true));
  const delta =
    summary.weightDeltaKg === undefined
      ? "—"
      : summary.weightDeltaKg === 0
        ? "0"
        : `${summary.weightDeltaKg < 0 ? "−" : "+"}${formatWeight(Math.abs(summary.weightDeltaKg), system, true)}`;

  return (
    <Surface padding="lg" style={styles.card}>
      <View style={styles.kpiRow}>
        <View style={styles.kpi}>
          <Text variant="caption" tone="textSecondary">
            Starting
          </Text>
          <Text variant="headline" weight="800" numeric>
            {fmtW(summary.startingWeightKg)}
          </Text>
        </View>
        <View style={styles.kpi}>
          <Text variant="caption" tone="textSecondary">
            Now · wk avg
          </Text>
          <Text variant="headline" weight="800" numeric>
            {fmtW(summary.nowWeeklyAvgWeightKg)}
          </Text>
        </View>
        <View style={styles.kpi}>
          <Text variant="caption" tone="textSecondary">
            Change
          </Text>
          <Text variant="headline" weight="800" numeric>
            {delta}
          </Text>
        </View>
      </View>

      <View style={styles.waistBlock}>
        <View style={styles.waistRow}>
          <Text variant="overline" tone="textTertiary" style={styles.waistLabel}>
            Waist
          </Text>
          <Text variant="overline" tone="textTertiary" style={styles.cell}>
            Start
          </Text>
          <Text variant="overline" tone="textTertiary" style={styles.cell}>
            Now
          </Text>
          <Text variant="overline" tone="textTertiary" style={styles.cell}>
            Change
          </Text>
        </View>
        <WaistRow label="Upper" site={summary.upperWaist} system={system} />
        <WaistRow label="Lower" site={summary.lowerWaist} system={system} />
      </View>
    </Surface>
  );
}

export default memo(WeeklySummaryCard);

const styles = StyleSheet.create({
  card: { gap: space.lg },
  kpiRow: { flexDirection: "row", gap: space.sm },
  kpi: { flex: 1, minWidth: 0, gap: 2 },
  waistBlock: { gap: space.xs },
  waistRow: { flexDirection: "row", alignItems: "center", gap: space.xs },
  waistLabel: { width: 52 },
  cell: { flex: 1, textAlign: "right" },
});
