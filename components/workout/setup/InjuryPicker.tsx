import { ChevronRightIcon } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import Chip from "@/components/ui/Chip";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import { space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { toggleInOrder } from "@/lib/utils/toggleInOrder";
import { injurySwaps } from "@/lib/workout/injurySwaps";
import { INJURY_AREAS } from "@/lib/workout/planSetup";
import { WORKOUT_INJURIES, type WorkoutInjury } from "@/shared/domain";

type Props = { value: readonly WorkoutInjury[]; onChange: (injuries: WorkoutInjury[]) => void };

/** Sore joints as chips, and what the workouts use instead. */
export default function InjuryPicker({ value, onChange }: Props) {
  const { color } = useColors();
  const swaps = injurySwaps([...value]);
  return (
    <View style={styles.container}>
      <View style={styles.areas}>
        {WORKOUT_INJURIES.map((injury) => (
          <Chip
            key={injury}
            label={INJURY_AREAS[injury]}
            selected={value.includes(injury)}
            onPress={() => {
              onChange(toggleInOrder(WORKOUT_INJURIES, [...value], injury));
            }}
            style={styles.area}
          />
        ))}
      </View>
      {swaps.length > 0 ? (
        <Surface style={styles.card}>
          <Text variant="overline" tone="textSecondary">
            We&apos;ll adjust
          </Text>
          {swaps.map(({ from, to }) => (
            <View key={from} style={styles.swap} accessible accessibilityLabel={`${to} instead of ${from}`}>
              <Text variant="subhead" tone="textSecondary" style={[styles.side, styles.gone]}>
                {from}
              </Text>
              <ChevronRightIcon size={16} color={color("textTertiary")} />
              <Text variant="subhead" weight="600" style={styles.side}>
                {to}
              </Text>
            </View>
          ))}
        </Surface>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: space.lg },
  areas: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  area: { minHeight: 44 },
  card: { gap: space.md },
  swap: { flexDirection: "row", alignItems: "center", gap: space.sm },
  side: { flex: 1, minWidth: 0 },
  gone: { textDecorationLine: "line-through" },
});
