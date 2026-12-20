import { StyleSheet, View } from "react-native";
import Stepper from "@/components/ui/Stepper";
import Text from "@/components/ui/Text";
import { radius, space, type FamilyKey } from "@/lib/ui/tokens";
import useColorFamily from "@/lib/ui/useColorFamily";

type Props = {
  family: FamilyKey;
  name: string;
  /** How the number came about. */
  reason: string;
  grams: number;
  step: number;
  range: { min: number; max: number };
  onChange: (grams: number) => void;
};

/** One macro: its name and reason, the grams, and − / +. */
export default function MacroTargetRow({ family, name, reason, grams, step, range, onChange }: Props) {
  const { data: dot } = useColorFamily(family);
  return (
    <View style={styles.row}>
      <View style={styles.text}>
        <View style={styles.name}>
          <View style={[styles.dot, { backgroundColor: dot }]} />
          <Text weight="600">{name}</Text>
        </View>
        <Text variant="caption" weight="500" tone="textSecondary" numeric>
          {reason}
        </Text>
      </View>
      <Text weight="800" numeric numberOfLines={1} style={styles.grams}>
        {`${grams} g`}
      </Text>
      {/* The pill sits at the top of its parent; the row centres this. */}
      <View>
        <Stepper
          value={grams}
          valueText={`${grams} grams`}
          min={range.min}
          max={range.max}
          accessibilityLabel={name}
          onDecrement={() => {
            onChange(grams - step);
          }}
          onIncrement={() => {
            onChange(grams + step);
          }}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: 68, flexDirection: "row", alignItems: "center", gap: space.sm, padding: space.md, paddingStart: space.lg },
  text: { flex: 1, minWidth: 0, gap: 2 },
  name: { flexDirection: "row", alignItems: "center", gap: space.sm },
  dot: { width: 8, height: 8, borderRadius: radius.full, flexShrink: 0 },
  grams: { minWidth: 56, textAlign: "right" },
});
