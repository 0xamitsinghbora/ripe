import { StyleSheet, View } from "react-native";
import LineChart from "@/components/ui/LineChart";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import useBodyweightBuckets from "@/lib/body/useBodyweightBuckets";
import useWeightUnit from "@/lib/units/useWeightUnit";
import { space } from "@/lib/ui/tokens";
import { latestValue, rangeSeries, type ChartRange } from "@/lib/workout/chart/rangeSeries";
import { round1 } from "@/shared/math";

/** Weight over the same time as the lifts. Says nothing about good or bad. */
export default function BodyweightTrend({ range }: { range: ChartRange }) {
  const unit = useWeightUnit();
  const data = rangeSeries(range, useBodyweightBuckets());
  const latest = latestValue(data);
  if (latest === null) {
    return (
      <Surface style={styles.card}>
        <Text variant="headline">No weigh-ins yet</Text>
        <Text tone="textSecondary">Log your weight on Today and it shows up here.</Text>
      </Surface>
    );
  }
  return (
    <Surface style={styles.card}>
      <View>
        <Text variant="caption" tone="textSecondary">
          Latest
        </Text>
        <Text variant="title1" weight="800" numeric>{`${round1(latest)} ${unit}`}</Text>
      </View>
      <LineChart height={150} tone="text" unit={unit} data={data} />
      {range === "1M" ? null : (
        <Text variant="caption" tone="textSecondary">
          {range === "3M" ? "Each point is a week's average." : "Each point is a month's average."}
        </Text>
      )}
    </Surface>
  );
}

const styles = StyleSheet.create({ card: { gap: space.md } });
