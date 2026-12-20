import PressableRow from "@/components/ui/PressableRow";
import Sparkline from "@/components/ui/Sparkline";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import type { ChartDatum } from "@/components/ui/LineChart";
import { useProfile } from "@/lib/db/hooks";
import useMacroBuckets from "@/lib/nutrition/useMacroBuckets";
import useQualityBuckets from "@/lib/nutrition/useQualityBuckets";
import type { ColorName } from "@/lib/ui/getColor";
import { space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import useWeightUnit from "@/lib/units/useWeightUnit";
import { round1 } from "@/shared/math";
import { averageValue, latestValue, rangeSeries, trendPercent } from "@/lib/workout/chart/rangeSeries";
import useBodyweightBuckets from "@/lib/body/useBodyweightBuckets";
import { eachDayOfInterval, format, subDays } from "date-fns";
import { type Href, useRouter } from "expo-router";
import { ChevronRightIcon } from "lucide-react-native";
import { useMemo } from "react";
import { StyleSheet, View } from "react-native";

const SPARK_W = 96;
const SPARK_H = 32;

type Row = {
  key: string;
  title: string;
  value: string;
  data: ChartDatum[];
  /** Which way is progress: colors the change. */
  good: "up" | "down" | "none";
  tone: ColorName;
  href: Href;
};

/** One line per trend: name, number, 30-day change, and the line itself. */
function TrendRow({ row }: { row: Row }) {
  const { color } = useColors();
  const router = useRouter();
  const change = trendPercent(row.data);
  const rounded = change == null ? null : round1(change);
  const isGood =
    rounded == null || rounded === 0 || row.good === "none" ? null : (rounded > 0) === (row.good === "up");

  return (
    <PressableRow
      accessibilityRole="button"
      accessibilityLabel={`${row.title}, ${row.value}${rounded != null ? `, ${rounded}%` : ""}`}
      onPress={() => {
        router.navigate(row.href);
      }}
      style={styles.row}
    >
      <View style={styles.text}>
        <Text variant="subhead" tone="textSecondary" numberOfLines={2}>
          {row.title}
        </Text>
        <Text variant="headline" numeric numberOfLines={2}>
          {row.value}
          {rounded != null ? (
            <Text
              variant="caption"
              weight="600"
              numeric
              tone={isGood == null ? "textTertiary" : isGood ? "success" : "danger"}
            >
              {`  ${rounded > 0 ? "+" : ""}${rounded.toFixed(1)}%`}
            </Text>
          ) : null}
        </Text>
      </View>
      <Sparkline data={row.data} width={SPARK_W} height={SPARK_H} tone={row.tone} />
      <ChevronRightIcon size={16} color={color("textTertiary")} />
    </PressableRow>
  );
}

/**
 * The last 30 days in one card: bodyweight, then average calories,
 * protein and food quality. Each row appears once it has data and opens its full chart.
 */
export default function HomeTrends() {
  const { color } = useColors();
  const unit = useWeightUnit();
  const goal = useProfile().data?.goal;
  const bodyweight = useBodyweightBuckets().daily;
  const calorieBuckets = useMacroBuckets("calories");
  const proteinBuckets = useMacroBuckets("protein");
  const qualityBuckets = useQualityBuckets();

  const weightSeries = useMemo(() => {
    const end = new Date();
    const days: Record<string, number | null> = {};
    for (const day of eachDayOfInterval({ start: subDays(end, 29), end })) {
      const key = format(day, "yyyy-MM-dd");
      days[key] = bodyweight[key] ?? null;
    }
    return rangeSeries("1M", { daily: days, weekly: {}, monthly: {} });
  }, [bodyweight]);
  const calorieSeries = useMemo(() => rangeSeries("1M", calorieBuckets), [calorieBuckets]);
  const proteinSeries = useMemo(() => rangeSeries("1M", proteinBuckets), [proteinBuckets]);
  const qualitySeries = useMemo(() => rangeSeries("1M", qualityBuckets), [qualityBuckets]);

  const rows: Row[] = [];
  const weight = latestValue(weightSeries);
  if (weight != null) {
    rows.push({
      key: "weight",
      title: "Bodyweight",
      value: `${Number.isInteger(weight) ? weight : weight.toFixed(1)} ${unit}`,
      data: weightSeries,
      good: goal === "gain" ? "up" : goal === "lose" ? "down" : "none",
      tone: "accent",
      href: "/app/(workout)/statistics/bodyweight",
    });
  }
  const kcal = averageValue(calorieSeries);
  if (kcal != null) {
    rows.push({
      key: "calories",
      title: `Calories · daily avg`,
      value: `${Math.round(kcal).toLocaleString()} kcal`,
      data: calorieSeries,
      good: "none",
      tone: "accent",
      href: "/app/(home)/calories",
    });
  }
  const protein = averageValue(proteinSeries);
  if (protein != null) {
    rows.push({
      key: "protein",
      title: `Protein · daily avg`,
      value: `${Math.round(protein)} g`,
      data: proteinSeries,
      good: "none",
      tone: "protein",
      href: "/app/(home)/protein",
    });
  }

  const quality = averageValue(qualitySeries);
  if (quality != null) {
    rows.push({
      key: "quality",
      title: `Quality · daily avg`,
      value: `${Math.round(quality)} / 100`,
      data: qualitySeries,
      good: "up",
      tone: "success",
      href: "/app/(home)/nutrients",
    });
  }

  if (rows.length === 0) return null;

  return (
    <View style={styles.section}>
      <Text variant="overline" tone="textSecondary">
        Last 30 days
      </Text>
      <Surface padding="none">
        {rows.map((row, i) => (
          <View key={row.key}>
            {i > 0 ? <View style={[styles.separator, { backgroundColor: color("border") }]} /> : null}
            <TrendRow row={row} />
          </View>
        ))}
      </Surface>
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: space.sm,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
  },
  text: {
    flex: 1,
    minWidth: 0,
  },
  separator: {
    height: StyleSheet.hairlineWidth,
    marginStart: space.lg,
  },
});
