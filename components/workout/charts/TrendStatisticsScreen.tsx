import { Stack } from "expo-router";
import { ChartLineIcon } from "lucide-react-native";
import EmptyState from "@/components/ui/EmptyState";
import LineChart from "@/components/ui/LineChart";
import SegmentedControl from "@/components/ui/SegmentedControl";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import {
  ScreenHeader,
  ScreenHeaderBackButton,
  ScreenHeaderTitle,
} from "@/components/ui/screen/ScreenHeader";
import {
  ScreenMain,
  ScreenMainScrollView,
} from "@/components/ui/screen/ScreenMain";
import useScrollY from "@/lib/hooks/reanimated/useScrollY";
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
import { useMemo, useState, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import TrendSummary from "./TrendSummary";
import { useTranslation } from "@/lib/i18n";

type Buckets = Parameters<typeof rangeSeries>[1];

type Props = {
  title: string;
  buckets: Buckets;
  unit?: string;
  formatValue?: (value: number) => string;
  goodDirection: "up" | "down" | "none";
  /** Headline number: the latest point, or the mean over the window. */
  summary?: "latest" | "average";
  /** Controls above the range selector (e.g. Score / 1RM switch). */
  controls?: ReactNode;
  footnote?: string;
  emptyLabel?: string;
  /** Series color; see `TrendCard`. */
  tone?: ColorName;
  /** Render inside a native Stack header instead of custom ScreenHeader. */
  nativeHeader?: boolean;
};

const RANGE_KEYS: Record<ChartRange, string> = {
  "1M": "last30",
  "3M": "last3m",
  "1Y": "last12m",
  All: "allTime",
};

/** Full-screen trend: latest value, range selector, scrubbable chart. */
export default function TrendStatisticsScreen({
  title,
  buckets,
  unit,
  formatValue,
  goodDirection,
  summary = "latest",
  controls,
  footnote,
  emptyLabel,
  tone,
  nativeHeader = false,
}: Props) {
  const { t } = useTranslation();
  const { scrollY, onScroll } = useScrollY();
  const [range, setRange] = useState<ChartRange>("1M");
  const data = useMemo(() => rangeSeries(range, buckets), [range, buckets]);
  // Nothing in any range: one quiet empty state, not a big blank chart with
  // a range picker that can't change anything.
  const hasAnyData = useMemo(
    () => rangeSeries("All", buckets).length > 0,
    [buckets],
  );

  return (
    <ScreenMain edges={[]}>
      {nativeHeader ? (
        <Stack.Screen options={{ title }} />
      ) : (
        <ScreenHeader scrollY={scrollY}>
          <ScreenHeaderBackButton />
          <ScreenHeaderTitle title={title} />
        </ScreenHeader>
      )}

      <ScreenMainScrollView
        scrollViewProps={{ onScroll }}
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
          ) : null}
          {hasAnyData ? controls : null}
          {hasAnyData ? (
            <Surface style={styles.card}>
              <TrendSummary
                value={
                  summary === "average" ? averageValue(data) : latestValue(data)
                }
                unit={unit}
                formatValue={formatValue}
                trend={trendPercent(data)}
                goodDirection={goodDirection}
                periodLabel={
                  summary === "average"
                    ? t("trend.dailyAverage", {
                        period: t(`trend.${RANGE_KEYS[range]}`),
                      })
                    : t(`trend.${RANGE_KEYS[range]}`)
                }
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
          ) : null}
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
