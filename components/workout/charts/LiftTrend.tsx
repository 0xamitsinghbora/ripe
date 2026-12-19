import { StyleSheet, View } from "react-native";
import LineChart from "@/components/ui/LineChart";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import { weightInUnit } from "@/lib/units/conversions";
import { formatLocalDate } from "@/lib/units/temporal";
import useWeightUnit from "@/lib/units/useWeightUnit";
import { space } from "@/lib/ui/tokens";
import { bestPoint, liftProgress, liftTrendNote, liftValue } from "@/lib/workout/liftProgress";
import { formatLoad } from "@/lib/workout/loads";
import type { WorkoutSession } from "@/lib/workout/sessionTypes";

type Props = { name: string; history: readonly WorkoutSession[]; since: number };

/** One lift: the best set, how it moved, and what that means. */
export default function LiftTrend({ name, history, since }: Props) {
  const unit = useWeightUnit();
  const lift = liftProgress(history, name, since);
  const best = bestPoint(lift);
  const { kind } = lift;
  if (!best) {
    return (
      <Surface style={styles.card}>
        <Text variant="headline">{name}</Text>
        <Text tone="textSecondary">Not done in this time. Pick a longer one below.</Text>
      </Surface>
    );
  }
  const small = kind === "weight" ? `× ${best.reps} ${best.reps === 1 ? "rep" : "reps"}` : kind === "seconds" ? "sec" : "reps";

  return (
    <Surface style={styles.card}>
      <View>
        <Text variant="caption" tone="textSecondary">
          Best set
        </Text>
        <View style={styles.best}>
          <Text variant="title1" weight="800" numeric>
            {kind === "weight" ? formatLoad(best.weight, unit) : best.reps}
          </Text>
          <Text weight="600" tone="textSecondary" numeric>
            {small}
          </Text>
        </View>
      </View>
      {lift.points.length > 1 ? (
        <LineChart
          height={150}
          tone="text"
          wholeNumbers={kind !== "weight"}
          unit={kind === "weight" ? unit : kind === "seconds" ? "sec" : "reps"}
          data={lift.points.map((point) => {
            const day = formatLocalDate(new Date(point.at), { day: "numeric", month: "short" });
            const value = liftValue(kind, point);
            return { label: day, axisLabel: day, value: kind === "weight" ? weightInUnit(value, unit) : value };
          })}
        />
      ) : null}
      <Text weight="600">{liftTrendNote(lift, unit)}</Text>
    </Surface>
  );
}

const styles = StyleSheet.create({
  card: { gap: space.md },
  best: { flexDirection: "row", alignItems: "baseline", gap: space.sm },
});
