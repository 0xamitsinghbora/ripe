import { useRouter } from "expo-router";
import { RulerIcon } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import Choice from "@/components/ui/Choice";
import LineChart from "@/components/ui/LineChart";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import TileRow from "@/components/ui/TileRow";
import { Toast } from "@/components/ui/Toast";
import { useProfile, useWeighIns } from "@/lib/db/hooks";
import { markMoment } from "@/lib/db/repositories/momentsRepository";
import { restoreTargets, setTargets, type TargetChoices } from "@/lib/db/repositories/profileRepository";
import { withCalories } from "@/lib/nutrition/rebalanceMacros";
import { plateauNote, plateauTrim } from "@/lib/progress/plateau";
import usePlateau, { usePlateauTrim } from "@/lib/progress/usePlateau";
import { weightDays } from "@/lib/progress/weightProgress";
import { space } from "@/lib/ui/tokens";
import { weightInUnit } from "@/lib/units/conversions";
import { formatMeasurement } from "@/lib/units/localization";
import { formatLocalDate } from "@/lib/units/temporal";
import useWeightUnit from "@/lib/units/useWeightUnit";
import { DAY_MS, formatInteger, round1 } from "@/shared/math";
import { safetyCalorieFloor } from "@/shared/nutrition/computeCalorieTarget";

const kcal = (value: number) => formatInteger(value);

/** DT-03: names a plateau before it's a worry, and offers waiting first. Nothing without one. */
export default function PlateauCards() {
  const router = useRouter();
  const { plateau, periodNear, now } = usePlateau();
  const trimmed = usePlateauTrim(now);
  const unit = useWeightUnit();
  const profile = useProfile();
  const weighIns = useWeighIns();
  const { data, targets } = profile;
  if (!plateau || !data) return null;

  const since = now - plateau.days * DAY_MS;
  const days = weightDays(weighIns, now).filter((day) => day.at >= since);
  const waists = (profile.measurements ?? []).filter((m) => m.at >= since && m.waist > 0);
  const waistFrom = waists.at(0);
  const waistTo = waists.length > 1 ? waists.at(-1) : undefined;
  const length = (cm: number) => formatMeasurement(cm, data.measurementSystem);
  const trim = trimmed ?? plateauTrim(targets.calories, safetyCalorieFloor(data, targets.calories, now));

  const eatLess = (to: number) => {
    const { suggestedTargets, kcalShift, macroSplit, holdsTargets, targetHistory } = profile;
    const before: TargetChoices = { targets, suggestedTargets, kcalShift, macroSplit, holdsTargets, targetHistory };
    setTargets(withCalories(targets, to));
    markMoment({ plateauTrim: { at: Date.now(), from: targets.calories, to } });
    Toast.show({
      text: `Your target is now ${kcal(to)} kcal a day`,
      variant: "success",
      action: {
        label: "Undo",
        onPress: () => {
          restoreTargets(before);
          markMoment({ plateauTrim: undefined });
        },
      },
    });
  };

  return (
    <>
      <Surface padding="lg" style={styles.card}>
        <Text variant="overline" tone="textSecondary" numeric>
          {`${plateau.days} days at about ${weightInUnit(plateau.aroundKg, unit).toFixed(1)} ${unit}`}
        </Text>
        <Text variant="title2" accessibilityRole="header">
          This is normal, and it usually breaks on its own
        </Text>
        <LineChart
          data={days.map((day, i) => ({
            label: formatLocalDate(day.at, { day: "numeric", month: "short" }),
            axisLabel: i === 0 ? formatLocalDate(day.at, { day: "numeric", month: "short" }) : i === days.length - 1 ? "Today" : "",
            value: day.trend === null ? null : round1(weightInUnit(day.trend, unit)),
            dot: day.raw === null ? null : round1(weightInUnit(day.raw, unit)),
          }))}
          height={100}
          unit={unit}
          formatValue={(value) => value.toFixed(1)}
        />
        <Text variant="caption" tone="textSecondary">
          {plateauNote(periodNear, unit)}
        </Text>
      </Surface>
      {waistFrom && waistTo ? (
        <Surface padding="none">
          <TileRow
            family="fiber"
            icon={RulerIcon}
            title="Waist"
            subtitle={
              waistFrom.waist === waistTo.waist
                ? `${length(waistTo.waist)}, the same over these ${plateau.days} days`
                : `${length(waistFrom.waist)} → ${length(waistTo.waist)} in the same ${plateau.days} days`
            }
            onPress={() => {
              router.push("/app/(settings)/tape");
            }}
          />
        </Surface>
      ) : null}
      <Surface padding="lg" style={styles.card}>
        <Text weight="700">What would you like to do?</Text>
        <View style={styles.choices} accessibilityRole="radiogroup">
          <Choice
            title="Keep going as I am"
            subtitle="Recommended. Check again on Monday"
            selected={!trimmed}
            onPress={() => {
              if (!trimmed) return;
              setTargets(withCalories(targets, trimmed.from));
              markMoment({ plateauTrim: undefined });
              Toast.show({ text: `Back to ${kcal(trimmed.from)} kcal a day`, variant: "success" });
            }}
          />
          {trim ? (
            <Choice
              title={`Eat ${kcal(trim.from - trim.to)} kcal less`}
              subtitle={`${kcal(trim.from)} → ${kcal(trim.to)} a day`}
              selected={trimmed !== undefined}
              onPress={() => {
                if (!trimmed) eatLess(trim.to);
              }}
            />
          ) : null}
        </View>
      </Surface>
    </>
  );
}

const styles = StyleSheet.create({
  card: { gap: space.md },
  choices: { gap: space.sm },
});
