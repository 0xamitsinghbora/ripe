import { StyleSheet, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import Text from "@/components/ui/Text";
import { space } from "@/lib/ui/tokens";
import useColorFamily from "@/lib/ui/useColorFamily";
import useColors from "@/lib/ui/useColors";
import type { MuscleHighlightData } from "@/lib/workout/muscleHighlight";
import type { Muscle } from "@/shared/planning/exerciseLibrary";
import { BACK_MUSCLE_PATHS, BODY_BASE_PATH, BODY_VIEWBOX, FRONT_MUSCLE_PATHS } from "./musclePaths";

type Props = {
  highlight: MuscleHighlightData;
};

/**
 * Compact static front/back silhouette highlighting primary (solid lavender)
 * and secondary (soft lavender) muscle groups. Zero network or 3D runtime cost.
 */
export default function MuscleHighlight({ highlight }: Props) {
  const { color } = useColors();
  const { data } = useColorFamily("train");
  const baseFill = color("fill");
  const baseStroke = color("border");

  return (
    <View
      style={styles.row}
      accessible
      accessibilityRole="image"
      accessibilityLabel={`Front and back muscles targeted: ${[...highlight.primary, ...highlight.secondary].join(", ")}`}
    >
      <BodyFigure
        label="Front"
        paths={FRONT_MUSCLE_PATHS}
        primary={highlight.primary}
        secondary={highlight.secondary}
        baseFill={baseFill}
        baseStroke={baseStroke}
        activeFill={data}
      />
      <BodyFigure
        label="Back"
        paths={BACK_MUSCLE_PATHS}
        primary={highlight.primary}
        secondary={highlight.secondary}
        baseFill={baseFill}
        baseStroke={baseStroke}
        activeFill={data}
      />
    </View>
  );
}

type FigureProps = {
  label: string;
  paths: Partial<Record<Muscle, readonly string[]>>;
  primary: readonly Muscle[];
  secondary: readonly Muscle[];
  baseFill: string;
  baseStroke: string;
  activeFill: string;
};

function BodyFigure({ label, paths, primary, secondary, baseFill, baseStroke, activeFill }: FigureProps) {
  return (
    <View style={styles.figure}>
      <Svg width={48} height={86} viewBox={BODY_VIEWBOX}>
        <Path d={BODY_BASE_PATH} fill={baseFill} stroke={baseStroke} strokeWidth={1.2} />
        {secondary.map((muscle) =>
          (paths[muscle] ?? []).map((d, i) => (
            <Path key={`${muscle}-s-${i}`} d={d} fill={activeFill} fillOpacity={0.38} />
          )),
        )}
        {primary.map((muscle) =>
          (paths[muscle] ?? []).map((d, i) => (
            <Path key={`${muscle}-p-${i}`} d={d} fill={activeFill} fillOpacity={1} />
          )),
        )}
      </Svg>
      <Text variant="caption" tone="textTertiary" maxFontSizeMultiplier={1.1}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: space.xs },
  figure: { alignItems: "center", gap: 2 },
});
