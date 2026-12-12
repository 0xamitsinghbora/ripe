import Icon from "@/components/ui/Icon";
import LineChart, { type ChartDatum } from "@/components/ui/LineChart";
import type { ColorName } from "@/lib/ui/getColor";
import PressableScale from "@/components/ui/PressableScale";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import { averageValue, latestValue, trendPercent } from "@/lib/workout/chart/rangeSeries";
import { minTouch, space } from "@/lib/ui/tokens";
import { ChevronRightIcon } from "lucide-react-native";
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import TrendSummary from "./TrendSummary";
import { useTranslation } from "@/lib/i18n";

type Props = {
  title: string;
  /** Extra header element after the title (e.g. a help button). */
  titleAccessory?: ReactNode;
  data: ChartDatum[];
  unit?: string;
  formatValue?: (value: number) => string;
  /** Which way is progress — colors the trend. */
  goodDirection: "up" | "down" | "none";
  /** Headline number: the latest point, or the mean over the window. */
  summary?: "latest" | "average";
  periodLabel?: string;
  onExpand?: () => void;
  emptyLabel?: string;
  /** Series color; monochrome by default, macros use their hue (`protein`…). */
  tone?: ColorName;
};

/** Cal AI-style progress card: title, latest value + trend, 30-day chart. */
export default function TrendCard({
  title,
  titleAccessory,
  data,
  unit,
  formatValue,
  goodDirection,
  summary = "latest",
  periodLabel: periodLabelProp,
  onExpand,
  tone,
  emptyLabel,
}: Props) {
  const { t } = useTranslation();
  const periodLabel = periodLabelProp ?? t("trend.last30");
  const value = summary === "average" ? averageValue(data) : latestValue(data);

  return (
    <Surface style={styles.card}>
      <PressableScale
        onPress={onExpand}
        disabled={!onExpand}
        accessibilityRole="button"
        accessibilityLabel={`${title} statistics`}
        style={styles.header}
      >
        <View style={styles.titleRow}>
          <Text variant="headline">{title}</Text>
          {titleAccessory}
        </View>
        {onExpand && <Icon icon={ChevronRightIcon} tone="textTertiary" flipRTL />}
      </PressableScale>

      <TrendSummary
        value={value}
        unit={unit}
        formatValue={formatValue}
        trend={trendPercent(data)}
        goodDirection={goodDirection}
        periodLabel={summary === "average" ? t("trend.dailyAverage", { period: periodLabel }) : periodLabel}
      />

      <LineChart
        data={data}
        height={value == null ? 72 : 180}
        unit={unit}
        formatValue={formatValue}
        emptyLabel={emptyLabel}
        tone={tone}
      />
    </Surface>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: space.md,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    minHeight: minTouch,
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
  },
});
