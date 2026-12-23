import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import WheelPicker, { WHEEL_ROW_HEIGHT } from "@/components/ui/WheelPicker";
import { space } from "@/lib/ui/tokens";
import { cmToIn, inToCm } from "@/lib/units/conversions";
import { ScrollView, StyleSheet, useWindowDimensions, View } from "react-native";

type TapeKey = "neck" | "waist" | "hip";

const LIMITS: Record<TapeKey, { min: number; max: number }> = {
  neck: { min: 25, max: 70 },
  waist: { min: 50, max: 180 },
  hip: { min: 50, max: 180 },
};

type Props = {
  /** Where the wheels start, cm. */
  values: Record<TapeKey, number>;
  isMetric: boolean;
  isFemale: boolean;
  /** True before the user moves any wheel (values are starting estimates). */
  isEstimate?: boolean;
  onChange: (key: TapeKey, cm: number) => void;
};

/** Neck, waist and hip wheels side by side, with where to measure. */
export default function TapeFields({ values, isMetric, isFemale, isEstimate = false, onChange }: Props) {
  const { height: windowHeight } = useWindowDimensions();
  const visibleRows = windowHeight < 760 ? 3 : 5;
  const unit = isMetric ? "cm" : "in";
  const toUnit = (cm: number) => Math.round(isMetric ? cm : cmToIn(cm));

  const fields = [
    {
      key: "neck",
      label: "Neck",
      hint: isFemale ? "Measure at the narrowest point of the neck" : "Measure just below the Adam's apple",
    },
    {
      key: "waist",
      label: "Waist",
      hint: isFemale
        ? "Narrowest point (more accurate than clothing size)"
        : "Directly over the navel (more accurate than jeans size)",
    },
    {
      key: "hip",
      label: "Hips",
      hint: isFemale
        ? "Widest part of the hips and buttocks"
        : "Widest part of the hips (for waist-to-hip ratio)",
    },
  ] as const;

  return (
    <View style={styles.container}>
      <Surface padding="md" style={styles.wheelsCard}>
        {isEstimate ? (
          <Text variant="caption" tone="textTertiary" style={styles.centered}>
            Starting from estimates — adjust any wheel to match your tape
          </Text>
        ) : null}
        <View style={styles.wheels}>
          {fields.map(({ key, label }) => {
            const min = toUnit(LIMITS[key].min);
            const max = toUnit(LIMITS[key].max);
            const value = Math.min(max, Math.max(min, toUnit(values[key])));
            return (
              <View key={key} style={styles.column}>
                <Text variant="overline" tone="textSecondary" style={styles.centered}>
                  {label}
                </Text>
                <View style={[styles.wheel, { height: WHEEL_ROW_HEIGHT * visibleRows }]}>
                  <WheelPicker
                    data={Array.from({ length: max - min + 1 }, (_, i) => `${min + i} ${unit}`)}
                    initialValue={`${value} ${unit}`}
                    accessibilityLabel={label}
                    visibleRows={visibleRows}
                    onValueChange={(text) => {
                      const picked = parseInt(text, 10);
                      onChange(key, isMetric ? picked : Math.round(inToCm(picked)));
                    }}
                  />
                </View>
              </View>
            );
          })}
        </View>
      </Surface>

      {/* Only this scrolls on a short phone: the wheels can't sit in a scroll view. */}
      <ScrollView style={styles.guide} showsVerticalScrollIndicator={false}>
        <Surface tone="raised" padding="md" style={styles.guideCard}>
          <Text variant="overline" tone="textSecondary">
            How to measure
          </Text>
          <View style={styles.guideList}>
            {fields.map(({ key, label, hint }) => (
              <View key={key} style={styles.guideRow}>
                <Text variant="caption" weight="600" style={styles.guideLabel}>
                  {label}
                </Text>
                <Text variant="caption" tone="textSecondary" style={styles.guideHint}>
                  {hint}
                </Text>
              </View>
            ))}
          </View>
        </Surface>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexShrink: 1,
    gap: space.md,
  },
  wheelsCard: {
    paddingVertical: space.md,
    gap: space.sm,
  },
  wheels: {
    flexDirection: "row",
    gap: space.xs,
  },
  column: {
    flex: 1,
    gap: space.sm,
  },
  wheel: {},
  centered: {
    textAlign: "center",
  },
  guide: {
    flexGrow: 0,
    flexShrink: 1,
  },
  guideCard: {
    gap: space.sm,
  },
  guideList: {
    gap: space.xs,
  },
  guideRow: {
    flexDirection: "row",
    gap: space.sm,
    alignItems: "flex-start",
  },
  guideLabel: {
    width: space["4xl"],
  },
  guideHint: {
    flex: 1,
  },
});
