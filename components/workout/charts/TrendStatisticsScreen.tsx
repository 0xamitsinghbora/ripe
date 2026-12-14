import { Stack } from "expo-router";
import { ChartLineIcon } from "lucide-react-native";
import EmptyState from "@/components/ui/EmptyState";
import LineChart from "@/components/ui/LineChart";
import SegmentedControl from "@/components/ui/SegmentedControl";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import {
  ScreenMain,
  ScreenMainScrollView,
} from "@/components/ui/screen/ScreenMain";
import type { ColorName } from "@/lib/ui/getColor";
import {
  averageValue,
  chartRanges,
  latestValue,
  rangeSeries,
  trendPercent,
  type ChartRange,
} from "@/lib/workout/chart/rangeSeries";
import { space } from "@/lib/ui/tokens";
import { useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";
import TrendSummary from "./TrendSummary";

type Buckets = Parameters<typeof rangeSeries>[1];

type Props = {
  title: string;
  buckets: Buckets;
  unit?: string;
  formatValue?: (value: number) => string;
  goodDirection: "up" | "down" | "none";
  /** Headline number: the latest point, or the mean over the window. */
  summary?: "latest" | "average";
  footnote?: string;
  emptyLabel?: string;
  tone?: ColorName;
};

const RANGE_LABELS: Record<ChartRange, string> = {
  "1M": "Last 30 days",
  "3M": "Last 3 months",
  "1Y": "Last 12 months",
  All: "All time",
};

/** Full-screen trend: latest value, range selector, scrubbable chart. */
export default function TrendStatisticsScreen({
  title,
  buckets,
  unit,
  formatValue,
  goodDirection,
  summary = "latest",
  footnote,
  emptyLabel,
  tone,
}: Props) {
  const [range, setRange] = useState<ChartRange>("1M");
  const data = useMemo(() => rangeSeries(range, buckets), [range, buckets]);
  // Nothing in any range: one quiet empty state, not a big blank chart with
  // a range picker that can't change anything.
  const hasAnyData = useMemo(
    () => rangeSeries("All", buckets).length > 0,
    [buckets],
  );
  const periodLabel = summary === "average"
    ? `Daily average · ${RANGE_LABELS[range]}`
    : RANGE_LABELS[range];

  return (
    <ScreenMain edges={[]}>
      <Stack.Screen options={{ title }} />

      <ScreenMainScrollView
        safeAreaProps={{ edges: ["left", "right", "bottom"] }}
      >
        <View style={styles.content}>
          {!hasAnyData ? (
            <EmptyState
              icon={ChartLineIcon}
              title={emptyLabel ?? title}
              message={footnote}
              style={styles.empty}
            />
          ) : (
            <Surface style={styles.card}>
              <TrendSummary
                value={
                  summary === "average" ? averageValue(data) : latestValue(data)
                }
                unit={unit}
                formatValue={formatValue}
                trend={trendPercent(data)}
                goodDirection={goodDirection}
                periodLabel={periodLabel}
              />
              <LineChart
                data={data}
                height={280}
                unit={unit}
                formatValue={formatValue}
                emptyLabel={emptyLabel}
                tone={tone}
              />
              <SegmentedControl
                options={[...chartRanges]}
                selectedOption={range}
                onChange={(r) => {
                  setRange(r as ChartRange);
                }}
              />
            </Surface>
          )}
          {hasAnyData && footnote && (
            <Text
              variant="subhead"
              tone="textSecondary"
              style={styles.footnote}
            >
              {footnote}
            </Text>
          )}
        </View>
      </ScreenMainScrollView>
    </ScreenMain>
  );
}

const styles = StyleSheet.create({
  // The scroll view's left/right safe area already adds the gutter.
  content: {
    paddingTop: space.lg,
    gap: space.lg,
  },
  card: {
    gap: space.lg,
  },
  footnote: {
    paddingHorizontal: space.xs,
  },
  empty: {
    paddingTop: space["3xl"],
  },
});
