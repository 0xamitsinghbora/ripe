import { ScrollView, StyleSheet, View } from "react-native";

import Text from "@/components/ui/Text";
import type { LoadedPlate } from "@/lib/workout/equipment";
import { radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";

type Props = {
  platesPerSide: LoadedPlate[];
};

/**
 * One barbell sleeve with the plates for a single side, largest against the
 * collar. Monochrome: plates are shaded by diameter (bumpers dark, change
 * plates light), not by competition color.
 */
export default function PlateVisualizer({ platesPerSide }: Props) {
  const { color } = useColors();

  const plates = platesPerSide.flatMap((p) =>
    Array.from({ length: p.count }, () => p),
  );

  const shade = (ratio: number) => {
    if (ratio >= 0.85) return { bg: color("text"), fg: color("bg") };
    if (ratio >= 0.6) return { bg: color("textSecondary"), fg: color("bg") };
    return { bg: color("textTertiary"), fg: color("text") };
  };

  return (
    <View style={[styles.canvas, { backgroundColor: color("fill") }]}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.row}
      >
        <View style={[styles.shaft, { backgroundColor: color("textTertiary") }]} />
        <View style={[styles.collar, { backgroundColor: color("textSecondary") }]} />
        <View style={styles.sleeve}>
          <View style={[styles.sleeveBar, { backgroundColor: color("textTertiary") }]} />
          {plates.map((p, i) => {
            const { bg, fg } = shade(p.spec.heightRatio);
            const height = Math.max(36, Math.round(p.spec.heightRatio * 104));
            return (
              <View
                key={`${p.weight.toString()}-${i.toString()}`}
                style={[
                  styles.plate,
                  { backgroundColor: bg, height, width: Math.max(12, p.spec.widthPx) },
                ]}
              >
                <Text
                  variant="caption"
                  numeric
                  numberOfLines={1}
                  maxFontSizeMultiplier={1}
                  style={[styles.plateLabel, { color: fg }]}
                >
                  {p.weight}
                </Text>
              </View>
            );
          })}
          <View style={styles.sleeveTip} />
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  canvas: {
    height: 132,
    borderRadius: radius.md,
    justifyContent: "center",
    overflow: "hidden",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: space.lg,
    minWidth: "100%",
  },
  shaft: {
    width: 32,
    height: 14,
    borderTopLeftRadius: 3,
    borderBottomLeftRadius: 3,
  },
  collar: {
    width: 12,
    height: 56,
    borderRadius: 3,
  },
  sleeve: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    paddingStart: 2,
  },
  sleeveBar: {
    position: "absolute",
    start: 0,
    end: 0,
    height: 18,
    borderRadius: 3,
  },
  plate: {
    borderRadius: 4,
    alignItems: "center",
    justifyContent: "center",
  },
  plateLabel: {
    fontSize: 9,
    lineHeight: 11,
    transform: [{ rotate: "-90deg" }],
    width: 40,
    textAlign: "center",
  },
  sleeveTip: {
    width: 48,
  },
});
