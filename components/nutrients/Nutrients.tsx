import {
  ScreenHeader,
  ScreenHeaderBackButton,
  ScreenHeaderTitle,
} from "@/components/ui/screen/ScreenHeader";
import {
  ScreenMain,
  ScreenMainScrollView,
  ScreenMainTitle,
} from "@/components/ui/screen/ScreenMain";
import Text from "@/components/ui/Text";
import { NutrientMetric, nutrientsData } from "@/config/nutrientsConfig";
import { NutrientsType } from "@/lib/db/types";
import useProgress from "@/lib/hooks/reanimated/useProgress";
import useScrollY from "@/lib/hooks/reanimated/useScrollY";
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
  const [lo, hi] = metric.target;
  const targetPercent = [(lo / metric.max) * 100, (hi / metric.max) * 100];

  const status = scaledValue > hi ? "over" : scaledValue >= lo ? "in" : "under";
  const barColor = status === "in" ? color("success") : status === "over" ? color("warning") : color("text");
  const pctOfTarget = lo > 0 ? Math.round((scaledValue / lo) * 100) : null;

  const barStyle = useAnimatedStyle(() => ({
    width: `${valuePercent * progress.value}%`,
  }));

  const roundedValue = metric.max > 20 ? Math.round(scaledValue) : Math.round(scaledValue * 10) / 10;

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
};

export default function Nutrients({ nutrients, title }: Props) {
  const { scrollY, onScroll } = useScrollY();
  const progress = useProgress();
  const { color } = useColors();

  return (
    <ScreenMain edges={[]}>
      <ScreenHeader scrollY={scrollY}>
        <ScreenHeaderBackButton />
        <ScreenHeaderTitle revealOnScroll title="Micronutrients" />
      </ScreenHeader>

      <ScreenMainScrollView
        scrollViewProps={{ onScroll, contentContainerStyle: { flexGrow: 1 } }}
        safeAreaProps={{ edges: ["left", "right", "bottom"] }}
      >
        <ScreenMainTitle title={title} />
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
                  const value =
                    (
                      nutrients?.[section.id] as
                        | Record<string, number | undefined>
                        | undefined
                    )?.[metric.id] ?? 0;

                  return (
                    <Metric
                      key={`summary-metric-${metric.label}`}
                      metric={metric}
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
