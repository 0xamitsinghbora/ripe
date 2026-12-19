import { Stack } from "expo-router";
import { ScreenMain } from "@/components/ui/screen/ScreenMain";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import Title from "@/components/ui/Title";
import { NutrientMetric, nutrientsData } from "@/config/nutrientsConfig";
import { isOptionalNutrient } from "@/shared/nutrition/nutrientShape";
import type { Nutrients as NutrientsData } from "@/shared/domain";
import useColors from "@/lib/ui/useColors";
import { gutter, radius, space } from "@/lib/ui/tokens";
import { memo } from "react";
import { FlatList, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

type NutrientCategory = (typeof nutrientsData)[number];

const unitScaleMap: Record<string, number> = {
  g: 1,
  mg: 1000,
  µg: 1000000,
  ml: 1,
  IU: 1,
};

type MetricProps = {
  metric: NutrientMetric;
  /** Undefined when no food had a value: shown as "No data", not 0. */
  value: number | undefined;
  showDivider?: boolean;
};

/**
 * Cronometer row: name · amount · % of target, with a thin bar where the
 * target range is shaded. Color carries meaning only: neutral below target,
 * green inside the range, amber above it.
 */
// Plain bars, no per-row animation: ~70 animated rows held the screen back ~2 s.
const Metric = memo(function Metric({ metric, value, showDivider = false }: MetricProps) {
  const { color } = useColors();
  const noData = value === undefined;
  const scaledValue = (value ?? 0) * unitScaleMap[metric.unit];
  const valuePercent = Math.min((scaledValue / metric.max) * 100, 100);
  // No target: amount only, neutral bar, no shaded band.
  const [lo, hi] = metric.target ?? [0, Infinity];
  const targetPercent = metric.target ? [(lo / metric.max) * 100, (hi / metric.max) * 100] : [0, 0];

  const status = !metric.target ? "under" : scaledValue > hi ? "over" : scaledValue >= lo ? "in" : "under";
  const barColor = status === "in" ? color("success") : status === "over" ? color("warning") : color("textTertiary");
  const pctOfTarget = lo > 0 ? Math.round((scaledValue / lo) * 100) : null;

  const roundedValue =
    metric.max > 20
      ? Math.round(scaledValue)
      : metric.max > 5
        ? Math.round(scaledValue * 10) / 10
        : Math.round(scaledValue * 100) / 100;

  return (
    <View
      style={[
        styles.metric,
        showDivider ? [styles.metricDivider, { borderTopColor: color("border") }] : null,
      ]}
    >
      <View style={styles.metricTop}>
        <Text variant="body" style={styles.flex} numberOfLines={1}>
          {metric.label}
        </Text>
        <Text variant="subhead" tone={noData ? "textTertiary" : "textSecondary"} numeric>
          {noData ? "No data" : `${roundedValue.toLocaleString()} ${metric.unit}`}
        </Text>
        <Text
          variant="subhead"
          weight="600"
          numeric
          tone={
            noData || (pctOfTarget === null && status !== "over")
              ? "textTertiary"
              : status === "in"
                ? "success"
                : status === "over"
                  ? "warning"
                  : "textTertiary"
          }
          style={styles.pct}
        >
          {pctOfTarget === null || noData ? "—" : `${pctOfTarget}%`}
        </Text>
      </View>
      <View style={[styles.track, { backgroundColor: color("fill") }]}>
        <View
          style={[
            styles.band,
            {
              backgroundColor: color("success", 0.2),
              left: `${targetPercent[0]}%`,
              right: `${Math.max(0, 100 - targetPercent[1])}%`,
            },
          ]}
        />
        <View style={[styles.bar, { backgroundColor: barColor, width: `${valuePercent}%` }]} />
      </View>
    </View>
  );
});

type Props = {
  nutrients?: NutrientsData;
  title: string;
  /** Optional personalized target range overrides for protein and fibre. */
  targetOverrides?: {
    protein?: [number, number];
    fiber?: [number, number];
  };
  /** Notes about the day, above the categories (a plan's B12, iron, ramp and step notes). */
  notes?: { text: string; warning?: boolean }[];
};

type Overrides = Props["targetOverrides"];

/** One category: its heading and a card of rows. */
const Section = memo(function Section({
  section,
  nutrients,
  targetOverrides,
}: {
  section: NutrientCategory;
  nutrients?: NutrientsData;
  targetOverrides: Overrides;
}) {
  return (
    <View style={styles.section}>
      <View style={styles.sectionHeader}>
        <Title variant="title2" serif>
          {section.categoryLabel}
        </Title>
        <Text variant="overline" tone="textTertiary">
          % target
        </Text>
      </View>
      <Surface padding="none" style={styles.metricsContainer}>
        {section.metrics.map((metric, index) => {
          const override =
            section.id === "carbs" && metric.id === "fiber"
              ? targetOverrides?.fiber
              : section.id === "protein" && metric.id === "total"
                ? targetOverrides?.protein
                : undefined;
          const effectiveMetric = override ? { ...metric, target: override } : metric;
          const raw = (nutrients?.[section.id] as Record<string, number | undefined> | undefined)?.[metric.id];
          // Optional minerals keep "no data" apart from 0.
          const value = isOptionalNutrient(section.id, metric.id) ? raw : (raw ?? 0);
          return (
            <Metric
              key={`summary-metric-${metric.label}`}
              metric={effectiveMetric}
              value={value}
              showDivider={index > 0}
            />
          );
        })}
      </Surface>
      {section.id === "minerals" ? (
        <Text variant="caption" tone="textSecondary" style={styles.note}>
          Few food tables measure chromium, molybdenum, chloride and fluoride, so these totals count only the foods that have a value.
        </Text>
      ) : null}
    </View>
  );
});

/**
 * Every nutrient of a day, by category. A list, not one long scroll view: the
 * first categories paint at once and the rest follow as you scroll.
 */
export default function Nutrients({ nutrients, title, targetOverrides, notes }: Props) {
  const insets = useSafeAreaInsets();

  return (
    <ScreenMain edges={[]}>
      <Stack.Screen options={{ title }} />
      <FlatList
        data={nutrientsData}
        keyExtractor={(section) => `micro-${section.id}-${section.categoryLabel}`}
        renderItem={({ item }) => (
          <Section section={item} nutrients={nutrients} targetOverrides={targetOverrides} />
        )}
        ListHeaderComponent={
          notes?.length ? (
            <Surface tone="raised" padding="lg" style={styles.notes}>
              <Text variant="overline" tone="textSecondary">
                Daily notes
              </Text>
              {notes.map((note) => (
                <Text key={note.text} variant="subhead" tone={note.warning ? "warning" : "textSecondary"}>
                  {note.text}
                </Text>
              ))}
            </Surface>
          ) : null
        }
        initialNumToRender={1}
        maxToRenderPerBatch={1}
        windowSize={5}
        contentInsetAdjustmentBehavior="automatic"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.container,
          { paddingLeft: insets.left + gutter, paddingRight: insets.right + gutter, paddingBottom: insets.bottom + space["3xl"] },
        ]}
      />
    </ScreenMain>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: space["2xl"],
    paddingBottom: space["3xl"],
  },
  section: {
    gap: space.sm,
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
    paddingHorizontal: space.xs,
  },
  metricsContainer: {
    paddingHorizontal: space.lg,
    paddingVertical: space.xs,
  },
  metric: {
    paddingVertical: space.md,
    gap: space.sm,
  },
  metricDivider: {
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  metricTop: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: space.md,
  },
  flex: {
    flex: 1,
  },
  notes: {
    gap: space.sm,
  },
  note: {
    paddingHorizontal: space.xs,
  },
  pct: {
    width: space["4xl"],
    textAlign: "right",
  },
  track: {
    height: space.xs + 2,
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
