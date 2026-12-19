import { useMemo } from "react";
import { StyleSheet, View } from "react-native";
import LineChart from "@/components/ui/LineChart";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import { useProfile, useWeighIns } from "@/lib/db/hooks";
import { trendWeightAt } from "@/lib/progress/trendWeight";
import { weightDays } from "@/lib/progress/weightProgress";
import { radius, space } from "@/lib/ui/tokens";
import useColorFamily from "@/lib/ui/useColorFamily";
import { weightInUnit } from "@/lib/units/conversions";
import { formatLocalDate } from "@/lib/units/temporal";
import useWeightUnit from "@/lib/units/useWeightUnit";
import { round1 } from "@/shared/math";
import { maintainBand } from "@/shared/nutrition/maintainBand";

const oneDecimal = (value: number) => value.toFixed(1);
const dayMonth = (at: number) => formatLocalDate(at, { day: "numeric", month: "short" });

/** The trend weight as a line, the weigh-ins behind it as dots, and where it's heading. */
export default function WeightTrendCard({ now }: { now: number }) {
  const { tint, ink } = useColorFamily("fiber");
  const unit = useWeightUnit();
  const weighIns = useWeighIns();
  const { data } = useProfile();
  // A weigh-in saved on this screen is newer than the visit.
  const until = Math.max(now, weighIns.at(-1)?.at ?? 0);
  const chart = useMemo(() => {
    const days = weightDays(weighIns, until);
    return days.map((day, i) => ({
      label: dayMonth(day.at),
      axisLabel: i === 0 ? dayMonth(day.at) : i === days.length - 1 ? "Today" : "",
      value: day.trend === null ? null : round1(weightInUnit(day.trend, unit)),
      dot: day.raw === null ? null : round1(weightInUnit(day.raw, unit)),
    }));
  }, [weighIns, until, unit]);

  const first = weighIns.at(0);
  // The last known weight: someone who skipped a fortnight still has one.
  const trend = trendWeightAt(weighIns, until) ?? weighIns.at(-1)?.kg ?? data?.weight;
  if (trend === undefined || !data) return null;

  const reached = data.goalReachedAt !== undefined;
  const around = reached ? data.maintainAroundKg : undefined;
  const keeping = around === undefined ? undefined : maintainBand(around, trend);
  const goalKg = reached ? undefined : data.phases?.at(-1)?.targetWeight;
  const show = (kg: number) => oneDecimal(weightInUnit(kg, unit));

  const change = first ? round1(trend - first.kg) : 0;
  const isTowardGoal = goalKg !== undefined && first !== undefined && change !== 0 && change < 0 === goalKg < first.kg;
  const note = keeping
    ? { within: "Within your range", above: "Just above your range", below: "Just under your range" }[keeping.status]
    : first && weighIns.length > 1 && change !== 0
      ? `${change < 0 ? "−" : "+"}${show(Math.abs(change))} ${unit} since ${dayMonth(first.at)}`
      : undefined;
  const isGood = keeping ? keeping.status === "within" : isTowardGoal;

  return (
    <Surface padding="lg" style={styles.card}>
      <View>
        <Text variant="caption" tone="textSecondary">
          Weight trend
        </Text>
        <View style={styles.row}>
          <Text variant="title1" weight="800" numeric>
            {`${show(trend)} ${unit}`}
          </Text>
          {note ? (
            <View style={isGood ? [styles.pill, { backgroundColor: tint }] : null}>
              <Text variant="caption" weight="700" numeric tone="textSecondary" color={isGood ? ink : undefined}>
                {note}
              </Text>
            </View>
          ) : null}
        </View>
      </View>
      {weighIns.length > 1 ? (
        <LineChart
          data={chart}
          height={150}
          unit={unit}
          formatValue={oneDecimal}
          goal={goalKg === undefined ? undefined : weightInUnit(goalKg, unit)}
          goalLabel={goalKg === undefined ? undefined : `Goal ${Math.round(weightInUnit(goalKg, unit))} ${unit}`}
          band={keeping ? { low: weightInUnit(keeping.low, unit), high: weightInUnit(keeping.high, unit) } : undefined}
        />
      ) : (
        <Text variant="subhead" tone="textSecondary">
          Your line starts with a second weigh-in. A few a week is plenty.
        </Text>
      )}
      {keeping ? (
        <Text variant="caption" tone="textSecondary" numeric>
          {`Your range · ${show(keeping.low)} to ${show(keeping.high)} ${unit}`}
        </Text>
      ) : null}
    </Surface>
  );
}

const styles = StyleSheet.create({
  card: { gap: space.md },
  row: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: space.sm },
  pill: { paddingHorizontal: space.md, paddingVertical: 6, borderRadius: radius.full },
});
