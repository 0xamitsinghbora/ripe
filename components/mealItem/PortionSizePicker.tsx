import { useState } from "react";
import { StyleSheet, View } from "react-native";
import PressableScale from "@/components/ui/PressableScale";
import Text from "@/components/ui/Text";
import { PORTION_SIZE_LABELS, type PortionSize, type SizedFood, type SizeOption } from "@/lib/meal/portions";
import { radius, space } from "@/lib/ui/tokens";
import useColorFamily from "@/lib/ui/useColorFamily";
import useColors from "@/lib/ui/useColors";
import { formatMeasurement } from "@/lib/units/localization";
import useMeasurementSystem from "@/lib/units/useMeasurementSystem";

type Props = {
  food: SizedFood;
  options: readonly SizeOption[];
  kcalPer100g: number;
  size: PortionSize;
  onChange: (size: PortionSize) => void;
};

/** Room the rings take around the discs. */
const RING = 5;

/** Three breads drawn in proportion to each other, to pick the one on the plate. */
export default function PortionSizePicker({ food, options, kcalPer100g, size, onChange }: Props) {
  const { color } = useColors();
  const system = useMeasurementSystem();
  const { tint, data } = useColorFamily("carbs");
  const [width, setWidth] = useState(0);
  const across = options.reduce((sum, o) => sum + o.cm, 0);
  const perCm = Math.max(0, width - 2 * space.md - options.length * 2 * RING) / across;

  return (
    <View
      style={styles.picker}
      onLayout={(e) => {
        setWidth(e.nativeEvent.layout.width);
      }}
    >
      <Text weight="700">{`Which size are your ${food.plural}?`}</Text>
      <View accessibilityRole="radiogroup" style={styles.row}>
        {options.map((option) => {
          const selected = option.size === size;
          const disc = option.cm * perCm;
          const kcal = Math.round((option.grams * kcalPer100g) / 100);
          return (
            <PressableScale
              key={option.size}
              feedback="selection"
              accessibilityRole="radio"
              accessibilityState={{ checked: selected }}
              accessibilityLabel={`${PORTION_SIZE_LABELS[option.size]}, ${option.cm} centimetres, ${kcal} calories each`}
              onPress={() => {
                onChange(option.size);
              }}
              style={styles.option}
            >
              <View
                style={[
                  styles.ring,
                  { borderColor: selected ? color("text") : "transparent", width: disc + 2 * RING, height: disc + 2 * RING },
                ]}
              >
                <View style={[styles.disc, { width: disc, height: disc, backgroundColor: tint, borderColor: data }]} />
              </View>
              <Text variant="caption" weight={selected ? "800" : "600"}>
                {PORTION_SIZE_LABELS[option.size]}
              </Text>
              <Text variant="caption" tone="textSecondary" numeric style={styles.center}>
                {`${formatMeasurement(option.cm, system)}\n${kcal} kcal`}
              </Text>
            </PressableScale>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  picker: { gap: space.md },
  row: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end", gap: space.md },
  option: { alignItems: "center", gap: 2 },
  ring: { borderRadius: radius.full, borderWidth: 2, alignItems: "center", justifyContent: "center", marginBottom: space.xs },
  disc: { borderRadius: radius.full, borderWidth: 1 },
  center: { textAlign: "center" },
});
