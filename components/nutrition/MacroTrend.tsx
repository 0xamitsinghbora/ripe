import { useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";
import BarWeek from "@/components/ui/BarWeek";
import LineChart from "@/components/ui/LineChart";
import SegmentedControl from "@/components/ui/SegmentedControl";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import useMacroBuckets from "@/lib/nutrition/useMacroBuckets";
import type { BarDay } from "@/lib/ui/barWeek";
import { space } from "@/lib/ui/tokens";
import { averageValue, rangeSeries } from "@/lib/workout/chart/rangeSeries";
import { formatInteger } from "@/shared/math";

const RANGES = ["Week", "Month", "3 months"] as const;
const PERIOD = { Week: "last 7 days", Month: "last 30 days", "3 months": "last 3 months" };

type Props = {
  macro: "calories" | "protein";
  title: string;
  unit: string;
  target: number;
  week: { days: BarDay[]; average?: number };
  /** One sentence about the week. */
  note?: string;
};

/** A macro over a week, a month or three: the daily average, the bars or line, and the target. */
export default function MacroTrend({ macro, title, unit, target, week, note }: Props) {
  const [range, setRange] = useState<(typeof RANGES)[number]>("Week");
  const buckets = useMacroBuckets(macro);
  const series = useMemo(() => rangeSeries(range === "3 months" ? "3M" : "1M", buckets), [range, buckets]);
  const average = range === "Week" ? week.average : averageValue(series);

  return (
    <View style={styles.stack}>
      <SegmentedControl
        options={[...RANGES]}
        selectedOption={range}
        onChange={(next) => {
          setRange(next as (typeof RANGES)[number]);
        }}
      />
      <Surface padding="lg" style={styles.card}>
        <View>
          <Text variant="caption" tone="textSecondary">
            {`Daily average, ${PERIOD[range]}`}
          </Text>
          <View style={styles.row}>
            <Text variant="title1" weight="800" numeric>
              {average === undefined || average === null ? "–" : formatInteger(average)}
            </Text>
            <Text variant="caption" tone="textSecondary" numeric>
              {`${unit} · target ${formatInteger(target)}`}
            </Text>
          </View>
        </View>
        {range === "Week" ? (
          <BarWeek days={week.days} title={`${title}, last 7 days`} highlightIndex={week.days.length - 1} target={target} />
        ) : (
          <LineChart data={series} height={180} unit={unit} formatValue={formatInteger} goal={target} goalLabel="Target" />
        )}
        {range === "Week" && note ? <Text variant="subhead">{note}</Text> : null}
        <Text variant="caption" tone="textSecondary">
          Days with nothing logged are left out of the average.
        </Text>
      </Surface>
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 14 },
  card: { gap: space.lg },
  row: { flexDirection: "row", flexWrap: "wrap", alignItems: "baseline", gap: 6 },
});
