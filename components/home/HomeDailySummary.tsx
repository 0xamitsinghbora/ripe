import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { Easing, FadeIn, FadeOut, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from "react-native-reanimated";
import { getTargets } from "@/config/nutrientsConfig";
import HomeWaterAdd, { canAddWater, WATER_ADD_SIZE, WaterSheet } from "@/components/home/HomeWaterAdd";
import AnimatedNumber from "@/components/ui/AnimatedNumber";
import PressableScale from "@/components/ui/PressableScale";
import ProgressRing from "@/components/ui/ProgressRing";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import { useProfile } from "@/lib/db/hooks";
import type { Macros, Micros } from "@/shared/domain";
import { formatFluidParts } from "@/lib/nutrition/hydration";
import useDayWater from "@/lib/nutrition/useDayWater";
import { duration, gutter, radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { haptic } from "@/lib/ui/haptics";

type Props = {
  totalMacros: Macros;
  totalMicros: Micros;
  /** The day shown (local midnight), for its water and its nutrients screen. */
  date: Date;
  /** The profile's adapted daily fibre target (g), when it has one. */
  fiberTarget?: number;
};

/** One column under the hero: label, value against target, and a bar. */
function Stat({
  name,
  value,
  target,
  valueText,
  targetText,
  tint,
  accessory,
}: {
  name: string;
  value: number;
  target: number;
  valueText: string;
  targetText: string;
  tint: string;
  /** A small button on the label's line (water's one-tap add). */
  accessory?: React.ReactNode;
}) {
  return (
    <View style={styles.stat}>
      <View style={styles.statLabel}>
        <Text
          variant="caption"
          tone="textSecondary"
          numberOfLines={1}
          style={accessory ? styles.statNameRoom : undefined}
        >
          {name}
        </Text>
        {/* Out of the flow: the label line keeps its height, so the three columns stay level. */}
        {accessory ? <View style={styles.accessory}>{accessory}</View> : null}
      </View>
      <Text variant="headline" numeric numberOfLines={1}>
        {valueText}
        <Text variant="subhead" tone="textTertiary" numeric>
          {` / ${targetText}`}
        </Text>
      </Text>
      <Bar ratio={target > 0 ? value / target : 0} tint={tint} />
    </View>
  );
}

/**
 * Progress toward an at-least target (protein, fibre, water): past the
 * target is still good, so the bar just stays full.
 */
function Bar({ ratio, tint }: { ratio: number; tint: string }) {
  const { color } = useColors();
  const reduceMotion = useReducedMotion();
  const fill = useSharedValue(Math.min(1, ratio));
  useEffect(() => {
    const to = Math.min(1, ratio);
    fill.set(reduceMotion ? to : withTiming(to, { duration: duration.slow, easing: Easing.out(Easing.cubic) }));
  }, [fill, ratio, reduceMotion]);
  const fillStyle = useAnimatedStyle(() => ({ width: `${fill.get() * 100}%` }));
  return (
    <View
      style={[
        styles.track,
        { backgroundColor: color("fill"), flexDirection: "row" },
      ]}
    >
      <Animated.View style={[{ backgroundColor: tint, borderRadius: radius.full }, fillStyle]} />
    </View>
  );
}

/**
 * The day's calories as one bar, split by where they came from: protein,
 * carbs and fat segments laid end to end against the goal. Says "how much"
 * and "of what" in a single glance, which a ring can't.
 */
function CalorieBar({ ratio, parts }: { ratio: number; parts: { key: string; kcal: number; tint: string }[] }) {
  const { color } = useColors();
  const total = parts.reduce((sum, p) => sum + p.kcal, 0);
  const filled = Math.min(1, ratio);
  return (
    <View
      style={[
        styles.calorieTrack,
        { backgroundColor: color("fill"), flexDirection: "row" },
      ]}
    >
      {total > 0
        ? parts
            .filter((p) => p.kcal > 0)
            .map((p) => (
              <View
                key={p.key}
                style={{
                  width: `${(p.kcal / total) * filled * 100}%`,
                  backgroundColor: ratio > 1 ? color("danger") : p.tint,
                }}
              />
            ))
        : null}
    </View>
  );
}

/**
 * What the calorie bar's colours are, shown while the card is held:
 * a dot in each segment's colour, its name and its calories.
 */
function CalorieLegend({ parts }: { parts: { key: string; name: string; kcal: number; tint: string }[] }) {
  return (
    <Animated.View entering={FadeIn.duration(duration.fast)} exiting={FadeOut.duration(duration.fast)} style={styles.legend}>
      {parts.map((p) => (
        <View key={p.key} style={styles.legendItem}>
          <View style={[styles.legendDot, { backgroundColor: p.tint }]} />
          <Text variant="caption" tone="textSecondary" numeric numberOfLines={1}>
            {`${p.name} ${Math.round(p.kcal).toLocaleString()} kcal`}
          </Text>
        </View>
      ))}
    </Animated.View>
  );
}

/**
 * The day in one card: calories left (the bar shows where they came from),
 * then the three at-least targets you can act on today: protein, fibre,
 * water. Carbs and fat are what's left once calories and protein are set, so
 * they live in the bar, not in columns. The quality score is a small ring in the corner;
 * the card opens every nutrient of the day.
 */
export default function HomeDailySummary({ totalMacros, totalMicros, date, fiberTarget }: Props) {
  const router = useRouter();
  const { color } = useColors();
  const { targets } = useProfile();
  const water = useDayWater(date);
  const [waterSheet, setWaterSheet] = useState(false);
  // Held: the bar's legend shows until the finger lifts.
  const [legend, setLegend] = useState(false);

  const left = Math.round(targets.calories - totalMacros.calories);
  const over = left < 0;
  const calorieRatio = targets.calories > 0 ? totalMacros.calories / targets.calories : 0;
  const calorieLabel = over ? `Calories over` : `Calories left`;
  const score = Math.round(totalMicros.score);
  const hasFood = totalMacros.calories > 0;
  const fiberGoal = fiberTarget ?? getTargets("carbs", "fiber")[0];
  // "1.3 / 3.6 L": the unit once, after the target.
  const waterValue = formatFluidParts(water.totalMl, water.system).value;
  const waterTarget = formatFluidParts(water.targetMl, water.system);

  const barParts = [
    { key: "protein", name: "Protein", kcal: totalMacros.protein * 4, tint: color("protein") },
    { key: "carbs", name: "Carbs", kcal: totalMacros.carbs * 4, tint: color("carbs") },
    { key: "fat", name: "Fat", kcal: totalMacros.fat * 9, tint: color("fat") },
  ];

  const openNutrients = () => {
    router.push({ pathname: "/app/(home)/nutrients", params: { day: String(date.getTime()) } });
  };

  return (
    <View style={styles.root}>
      <Surface padding="none">
        <PressableScale
          scaleTo={0.99}
          accessibilityRole="button"
          accessibilityLabel={`${Math.abs(left).toLocaleString()} ${calorieLabel}, Quality ${hasFood ? score : "none"}, Protein ${Math.round(totalMacros.protein)} g, Fiber ${Math.round(totalMicros.fiber)} g, Water ${waterValue} ${waterTarget.unit}`}
          accessibilityHint="All nutrients"
          onPress={openNutrients}
          onLongPress={() => {
            haptic.selection();
            setLegend(true);
          }}
          onPressOut={() => {
            setLegend(false);
          }}
        >
          <View style={styles.hero}>
            <View style={styles.heroRow}>
              <View style={styles.number}>
                <AnimatedNumber variant="display" tone={over ? "danger" : "text"} value={Math.abs(left)} />
                <Text variant="subhead" weight="500" tone={over ? "danger" : "textTertiary"} numberOfLines={1}>
                  {over ? "kcal over" : "kcal left"}
                </Text>
              </View>
              {/* The day's quality as a score ring: 0–100, filled as the day's food gets better. */}
              <View style={styles.quality}>
                <ProgressRing progress={score / 100} size={44} strokeWidth={4} color={color("success")}>
                  {/* Nothing eaten yet is no score, not a bad one. */}
                  <Text variant="subhead" weight="700" numeric tone={hasFood ? "text" : "textTertiary"}>
                    {hasFood ? score : "–"}
                  </Text>
                </ProgressRing>
                <Text variant="caption" tone="textSecondary" numberOfLines={1}>
                  Quality
                </Text>
              </View>
            </View>
            <CalorieBar ratio={calorieRatio} parts={barParts} />
            {legend ? <CalorieLegend parts={barParts} /> : null}
          </View>
          <View style={[styles.divider, { backgroundColor: color("border") }]} />
          <View style={styles.stats}>
            <Stat
              name="Protein"
              value={totalMacros.protein}
              target={targets.protein}
              valueText={String(Math.round(totalMacros.protein))}
              targetText={`${Math.round(targets.protein)} g`}
              tint={color("protein")}
            />
            <Stat
              name="Fiber"
              value={totalMicros.fiber}
              target={fiberGoal}
              valueText={String(Math.round(totalMicros.fiber))}
              targetText={`${Math.round(fiberGoal)} g`}
              tint={color("success")}
            />
            <Stat
              name="Water"
              value={water.totalMl}
              target={water.targetMl}
              valueText={waterValue}
              targetText={`${waterTarget.value} ${waterTarget.unit}`}
              tint={color("info")}
              accessory={
                canAddWater(date) ? (
                  <HomeWaterAdd
                    date={date}
                    system={water.system}
                    targetMl={water.targetMl}
                    onHold={() => {
                      setWaterSheet(true);
                    }}
                  />
                ) : undefined
              }
            />
          </View>
        </PressableScale>
      </Surface>
      {/* Outside the card's pressable, so a touch on the sheet can't open the nutrients screen. */}
      <WaterSheet
        visible={waterSheet}
        date={date}
        system={water.system}
        targetMl={water.targetMl}
        onClose={() => {
          setWaterSheet(false);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    paddingHorizontal: gutter,
    paddingTop: space.sm,
  },
  hero: {
    gap: space.sm,
    paddingHorizontal: space.lg,
    paddingTop: space.md,
    paddingBottom: space.md,
  },
  heroRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
  },
  quality: {
    alignItems: "center",
    gap: 2,
  },
  number: {
    flex: 1,
    flexDirection: "row",
    alignItems: "baseline",
    gap: space.xs,
  },
  calorieTrack: {
    height: 10,
    borderRadius: radius.full,
    overflow: "hidden",
    gap: 2,
    marginTop: space.xs,
  },
  legend: {
    flexDirection: "row",
    flexWrap: "wrap",
    columnGap: space.md,
    rowGap: space.xs,
  },
  legendItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: radius.full,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    marginHorizontal: space.lg,
  },
  track: {
    height: 4,
    borderRadius: radius.full,
    overflow: "hidden",
    marginTop: 2,
  },
  stats: {
    flexDirection: "row",
    gap: space.lg,
    paddingHorizontal: space.lg,
    paddingTop: space.md,
    paddingBottom: space.md,
  },
  stat: {
    flex: 1,
    minWidth: 0,
    gap: space.xs,
  },
  statLabel: {
    flexDirection: "row",
    alignItems: "center",
  },
  // Clear of the add button, which sits over the end of this line.
  statNameRoom: {
    flexShrink: 1,
    paddingEnd: WATER_ADD_SIZE + space.xs,
  },
  accessory: {
    position: "absolute",
    end: 0,
    top: "50%",
    marginTop: -WATER_ADD_SIZE / 2,
  },
});
