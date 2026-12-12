import { Stack } from "expo-router";
import {
  ScreenMain,
  ScreenMainScrollView,
} from "@/components/ui/screen/ScreenMain";
import Text from "@/components/ui/Text";
import { NutrientMetric, nutrientsData } from "@/config/nutrientsConfig";
import { NutrientsType } from "@/lib/db/types";
import useProgress from "@/lib/hooks/reanimated/useProgress";
import useColors from "@/lib/ui/useColors";
import { radius, space } from "@/lib/ui/tokens";
import { StyleSheet, View } from "react-native";
import Animated, {
  SharedValue,
  useAnimatedStyle,
} from "react-native-reanimated";

const unitScaleMap: Record<string, number> = {
  g: 1,
  mg: 1000,
  µg: 1000000,
  ml: 1,
  IU: 1,
};

type MetricProps = {
  metric: NutrientMetric;
  value: number;
  progress: SharedValue<number>;
};

/**
 * Cronometer row: name · amount · % of target, with a thin bar where the
 * target range is shaded. Color carries meaning only: neutral below target,
 * green inside the range, amber above it.
 */
function Metric({ metric, value, progress }: MetricProps) {
  const { color } = useColors();
  const scaledValue = value * unitScaleMap[metric.unit];
  const valuePercent = Math.min((scaledValue / metric.max) * 100, 100);
  // No target: amount only, neutral bar, no shaded band.
  const [lo, hi] = metric.target ?? [0, Infinity];
  const targetPercent = metric.target ? [(lo / metric.max) * 100, (hi / metric.max) * 100] : [0, 0];

  const status = !metric.target ? "under" : scaledValue > hi ? "over" : scaledValue >= lo ? "in" : "under";
  const barColor = status === "in" ? color("success") : status === "over" ? color("warning") : color("text");
  const pctOfTarget = lo > 0 ? Math.round((scaledValue / lo) * 100) : null;

  const barStyle = useAnimatedStyle(() => ({
    width: `${valuePercent * progress.value}%`,
  }));

  const roundedValue =
    metric.max > 20
      ? Math.round(scaledValue)
      : metric.max > 5
        ? Math.round(scaledValue * 10) / 10
        : Math.round(scaledValue * 100) / 100;

  return (
    <View style={styles.metric}>
      <View style={styles.metricTop}>
        <Text variant="body" style={styles.flex} numberOfLines={1}>
          {metric.label}
        </Text>
        <Text variant="subhead" tone="textSecondary" numeric>
          {roundedValue.toLocaleString()} {metric.unit}
        </Text>
        <Text
          variant="subhead"
          numeric
          tone={
            pctOfTarget === null && status !== "over"
              ? "textTertiary"
              : status === "in"
                ? "success"
                : status === "over"
                  ? "warning"
                  : "textTertiary"
          }
          style={styles.pct}
        >
          {pctOfTarget === null ? "—" : `${pctOfTarget}%`}
        </Text>
      </View>
      <View style={[styles.track, { backgroundColor: color("fill") }]}>
        <View
          style={[
            styles.band,
            {
              backgroundColor: color("success", 0.18),
              left: `${targetPercent[0]}%`,
              right: `${Math.max(0, 100 - targetPercent[1])}%`,
            },
          ]}
        />
        <Animated.View style={[styles.bar, { backgroundColor: barColor }, barStyle]} />
      </View>
    </View>
  );
}

type Props = {
  nutrients?: NutrientsType;
  title: string;
  /** Optional personalized target range overrides for protein and fibre. */
  targetOverrides?: {
    protein?: [number, number];
    fiber?: [number, number];
  };
};

export default function Nutrients({ nutrients, title, targetOverrides }: Props) {
  const progress = useProgress();
  const { color } = useColors();

  return (
    <ScreenMain edges={[]}>
      <Stack.Screen options={{ title }} />

      <ScreenMainScrollView
        scrollViewProps={{ contentContainerStyle: { flexGrow: 1 } }}
        safeAreaProps={{ edges: ["left", "right", "bottom"] }}
      >
        <View style={styles.container}>
          {nutrientsData.map((section) => (
            <View
              key={`micro-${section.id}-${section.categoryLabel}`}
              style={styles.section}
            >
              <Text variant="subhead" tone="textSecondary" style={styles.sectionTitle}>
                {section.categoryLabel}
              </Text>
              <View style={[styles.metricsContainer, { backgroundColor: color("surface") }]}>
                {section.metrics.map((metric) => {
                  const override =
                    section.id === "carbs" && metric.id === "fiber"
                      ? targetOverrides?.fiber
                      : section.id === "protein" && metric.id === "total"
                        ? targetOverrides?.protein
                        : undefined;
                  const effectiveMetric = override ? { ...metric, target: override } : metric;
                  const value =
                    (
                      nutrients?.[section.id] as
                        | Record<string, number | undefined>
                        | undefined
                    )?.[metric.id] ?? 0;

                  return (
                    <Metric
                      key={`summary-metric-${metric.label}`}
                      metric={effectiveMetric}
                      value={value}
                      progress={progress}
                    />
                  );
                })}
              </View>
            </View>
          ))}
        </View>
      </ScreenMainScrollView>
    </ScreenMain>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: space.xl,
    paddingBottom: space["2xl"],
  },
  section: {
    gap: space.sm,
  },
  sectionTitle: {
    paddingHorizontal: space.xs,
  },
  metricsContainer: {
    borderRadius: radius.lg,
    paddingHorizontal: space.lg,
    paddingVertical: space.sm,
  },
  metric: {
    paddingVertical: space.md,
    gap: space.sm,
  },
  metricTop: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: space.md,
  },
  flex: {
    flex: 1,
  },
  pct: {
    width: 48,
    textAlign: "right",
  },
  track: {
    height: 5,
    borderRadius: radius.full,
    overflow: "hidden",
  },
  band: {
    position: "absolute",
    top: 0,
    bottom: 0,
  },
  bar: {
    height: "100%",
    borderRadius: radius.full,
  },
});
