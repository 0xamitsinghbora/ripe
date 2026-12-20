import { StyleSheet, View } from "react-native";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import { weightInUnit } from "@/lib/units/conversions";
import useWeightUnit from "@/lib/units/useWeightUnit";
import { space } from "@/lib/ui/tokens";
import { durationText } from "@/lib/workout/historyWeeks";
import type { WorkoutSession } from "@/lib/workout/sessionTypes";
import { formatInteger } from "@/shared/math";

/** Time, sets and volume as three small cards. No volume for a workout without weights. */
export default function SessionStats({ session }: { session: WorkoutSession }) {
  const unit = useWeightUnit();
  const stats = [
    { label: "Time", value: durationText(Math.max(60, session.durationSeconds)) },
    { label: "Sets", value: String(session.totalSets) },
    ...(session.volumeKg > 0
      ? [{ label: "Volume", value: `${formatInteger(weightInUnit(session.volumeKg, unit))} ${unit}` }]
      : []),
  ];
  return (
    <View style={styles.row}>
      {stats.map(({ label, value }) => (
        <Surface key={label} padding="md" style={styles.card}>
          <Text variant="caption" tone="textSecondary">
            {label}
          </Text>
          <Text variant="headline" weight="800" numeric numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
            {value}
          </Text>
        </Surface>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", gap: space.sm },
  card: { flex: 1, minWidth: 0, gap: 2 },
});
