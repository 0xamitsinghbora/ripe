import { isSameDay } from "date-fns";
import { useRouter } from "expo-router";
import { ChevronRightIcon } from "lucide-react-native";
import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import Animated, {
  Easing,
  FadeIn,
  FadeOut,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { getTargets } from "@/config/nutrientsConfig";
import HomeWaterAdd, { canAddWater, WATER_ADD_SIZE, WaterSheet } from "@/components/home/HomeWaterAdd";
import AnimatedNumber from "@/components/ui/AnimatedNumber";
import PressableScale from "@/components/ui/PressableScale";
import ProgressRing from "@/components/ui/ProgressRing";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import { useWorkoutSession } from "@/context/WorkoutSessionContext";
import { useProfile, useWeighIns, useWorkoutPlan } from "@/lib/db/hooks";
import { formatFluidParts } from "@/lib/nutrition/hydration";
import useDayWater from "@/lib/nutrition/useDayWater";
import {
  computeHealthOsSummary,
  type PillarBreakdownItem,
  wholeDaysSince,
} from "@/lib/progress/healthOsScore";
import { continuousCurve, duration, gutter, radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { haptic } from "@/lib/ui/haptics";
import { planToday } from "@/lib/workout/planToday";
import type { Macros, Micros } from "@/shared/domain";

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
    fill.set(
      reduceMotion
        ? to
        : withTiming(to, { duration: duration.slow, easing: Easing.out(Easing.cubic) }),
    );
  }, [fill, ratio, reduceMotion]);
  const fillStyle = useAnimatedStyle(() => ({ width: `${fill.get() * 100}%` }));
  return (
    <View style={[styles.track, { backgroundColor: color("fill"), flexDirection: "row" }]}>
      <Animated.View style={[{ backgroundColor: tint, borderRadius: radius.full }, fillStyle]} />
    </View>
  );
}

/**
 * The day's calories as one bar, split by where they came from: protein,
 * carbs and fat segments laid end to end against the goal.
 */
function CalorieBar({
  ratio,
  parts,
}: {
  ratio: number;
  parts: { key: string; kcal: number; tint: string }[];
}) {
  const { color } = useColors();
  const total = parts.reduce((sum, p) => sum + p.kcal, 0);
  const filled = Math.min(1, ratio);
  return (
    <View style={[styles.calorieTrack, { backgroundColor: color("fill"), flexDirection: "row" }]}>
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
function CalorieLegend({
  parts,
}: {
  parts: { key: string; name: string; kcal: number; tint: string }[];
}) {
  return (
    <Animated.View
      entering={FadeIn.duration(duration.fast)}
      exiting={FadeOut.duration(duration.fast)}
      style={styles.legend}
    >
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

function PillarTile({ item, active }: { item: PillarBreakdownItem; active: boolean }) {
  const { color } = useColors();
  const tint = color(item.tone);
  return (
    <View
      style={[
        styles.pillarTile,
        continuousCurve,
        { backgroundColor: color("fill", 0.55) },
      ]}
    >
      <View style={styles.pillarHead}>
        <View style={[styles.pillarDot, { backgroundColor: tint }]} />
        <Text variant="caption" tone="textSecondary" numberOfLines={1} style={styles.pillarLabel}>
          {item.label}
        </Text>
        <Text
          variant="subhead"
          weight="700"
          numeric
          tone={active || item.score > 0 ? "text" : "textTertiary"}
        >
          {active || item.score > 0 ? item.score : "–"}
        </Text>
      </View>
      <View style={[styles.pillarTrack, { backgroundColor: color(item.tone, 0.2) }]}>
        <View
          style={[
            styles.pillarFill,
            {
              width: `${Math.min(100, Math.max(0, item.score))}%`,
              backgroundColor: tint,
            },
          ]}
        />
      </View>
      <Text variant="caption" tone="textTertiary" numeric numberOfLines={1}>
        {item.detail}
      </Text>
    </View>
  );
}

/**
 * Hero HealthOS summary card: unified daily HealthOS score in a 4-pillar
 * segmented ring + 4-pillar breakdown (Diet, Workout, Recovery, Hydration),
 * followed by calories left, macro bar, and Protein / Fiber / Water columns.
 */
export default function HomeDailySummary({
  totalMacros,
  totalMicros,
  date,
  fiberTarget,
}: Props) {
  const router = useRouter();
  const { color } = useColors();
  const { targets } = useProfile();
  const water = useDayWater(date);
  const workoutPlan = useWorkoutPlan();
  const { workoutHistory, activeSession } = useWorkoutSession();
  const weighIns = useWeighIns();
  const [waterSheet, setWaterSheet] = useState(false);
  const [legend, setLegend] = useState(false);

  const left = Math.round(targets.calories - totalMacros.calories);
  const over = left < 0;
  const calorieRatio = targets.calories > 0 ? totalMacros.calories / targets.calories : 0;
  const calorieLabel = over ? "Calories over" : "Calories left";
  const qualityScore = Math.round(totalMicros.score);
  const hasFood = totalMacros.calories > 0;
  const fiberGoal = fiberTarget ?? getTargets("carbs", "fiber")[0];
  const waterValue = formatFluidParts(water.totalMl, water.system).value;
  const waterTarget = formatFluidParts(water.targetMl, water.system);

  const viewingToday = isSameDay(date, new Date());
  const trainedOnDay = workoutHistory.some((s) => isSameDay(s.startTime, date));
  const lastWorkoutBeforeDay = workoutHistory
    .filter((s) => s.startTime <= date.getTime() + 86_400_000)
    .reduce<number | undefined>((max, s) => (max === undefined || s.startTime > max ? s.startTime : max), undefined);
  const lastWeighIn = weighIns.at(-1)?.at;
  const plannedName =
    viewingToday && workoutPlan && workoutPlan.days.length > 0
      ? workoutPlan.days[planToday(workoutPlan, workoutHistory).index]?.name
      : undefined;

  const healthOs = computeHealthOsSummary({
    calories: totalMacros.calories,
    targetCalories: targets.calories,
    protein: totalMacros.protein,
    targetProtein: targets.protein,
    qualityScore,
    waterMl: water.totalMl,
    targetWaterMl: water.targetMl,
    trainedOnDay,
    workoutActive: viewingToday && activeSession !== null,
    hasWorkoutPlan: Boolean(workoutPlan && workoutPlan.days.length > 0),
    plannedWorkoutName: plannedName,
    daysSinceLastWorkout: wholeDaysSince(lastWorkoutBeforeDay, date.getTime()),
    daysSinceWeighIn: wholeDaysSince(lastWeighIn, Date.now()),
    waterDisplayText: `${waterValue} / ${waterTarget.value} ${waterTarget.unit}`,
  });

  const segments = healthOs.pillars.map((p) => ({
    value: p.score / 400,
    tone: p.tone,
  }));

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
          feedback="light"
          scaleTo={0.99}
          accessibilityRole="button"
          accessibilityLabel={`HealthOS score ${healthOs.hasActivity ? healthOs.score : "none"}. ${Math.abs(left).toLocaleString()} ${calorieLabel}, Protein ${Math.round(totalMacros.protein)} g, Fiber ${Math.round(totalMicros.fiber)} g, Water ${waterValue} ${waterTarget.unit}`}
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
            <View style={styles.heroHeader}>
              <Text variant="overline" tone="textSecondary">
                HealthOS index
              </Text>
              <View style={styles.nutrientsHint}>
                <Text variant="caption" weight="600" tone="textSecondary">
                  Nutrients
                </Text>
                <ChevronRightIcon size={14} color={color("textTertiary")} />
              </View>
            </View>

            <View style={styles.heroRow}>
              <View style={styles.ringWrap}>
                <ProgressRing
                  progress={healthOs.score / 100}
                  segments={segments}
                  size={86}
                  strokeWidth={8}
                  trackColor={color("fill")}
                >
                  <View style={styles.ringCenter}>
                    <Text
                      variant="title2"
                      weight="700"
                      numeric
                      tone={healthOs.hasActivity ? "text" : "textTertiary"}
                    >
                      {healthOs.hasActivity ? healthOs.score : "–"}
                    </Text>
                    <Text variant="overline" tone="textTertiary">
                      Score
                    </Text>
                  </View>
                </ProgressRing>
              </View>

              <View style={styles.pillarGrid}>
                {healthOs.pillars.map((item) => (
                  <PillarTile key={item.key} item={item} active={healthOs.hasActivity} />
                ))}
              </View>
            </View>

            <View style={styles.caloriesBlock}>
              <View style={styles.calorieRow}>
                <View style={styles.number}>
                  <AnimatedNumber
                    variant="title1"
                    tone={over ? "danger" : "text"}
                    value={Math.abs(left)}
                  />
                  <Text
                    variant="subhead"
                    weight="500"
                    tone={over ? "danger" : "textSecondary"}
                    numberOfLines={1}
                  >
                    {over ? "kcal over" : "kcal left"}
                  </Text>
                </View>
                <View style={[styles.qualityBadge, { backgroundColor: color("fill") }]}>
                  <Text variant="caption" tone="textSecondary">
                    Quality{" "}
                  </Text>
                  <Text
                    variant="caption"
                    weight="700"
                    numeric
                    tone={hasFood ? "success" : "textTertiary"}
                  >
                    {hasFood ? `${qualityScore}` : "–"}
                  </Text>
                </View>
              </View>
              <CalorieBar ratio={calorieRatio} parts={barParts} />
              {legend ? <CalorieLegend parts={barParts} /> : null}
            </View>
          </View>

          <View style={[styles.divider, { backgroundColor: color("border", 0.7) }]} />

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
              tint={color("sleep")}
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
    gap: space.md,
    paddingHorizontal: space.md,
    paddingTop: space.md,
    paddingBottom: space.md,
  },
  heroHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: space.xs,
  },
  nutrientsHint: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
  },
  heroRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
  },
  ringWrap: {
    alignItems: "center",
    justifyContent: "center",
  },
  ringCenter: {
    alignItems: "center",
    justifyContent: "center",
  },
  pillarGrid: {
    flex: 1,
    minWidth: 0,
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  pillarTile: {
    flexGrow: 1,
    flexBasis: "47%",
    minWidth: 0,
    borderRadius: radius.sm,
    paddingHorizontal: 7,
    paddingVertical: 6,
    gap: 4,
  },
  pillarHead: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  pillarDot: {
    width: 6,
    height: 6,
    borderRadius: radius.full,
  },
  pillarLabel: {
    flex: 1,
    minWidth: 0,
  },
  pillarTrack: {
    height: 3,
    borderRadius: radius.full,
    overflow: "hidden",
  },
  pillarFill: {
    height: "100%",
    borderRadius: radius.full,
  },
  caloriesBlock: {
    gap: space.xs,
  },
  calorieRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
  },
  number: {
    flex: 1,
    flexDirection: "row",
    alignItems: "baseline",
    gap: space.xs,
  },
  qualityBadge: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: space.sm,
    paddingVertical: 3,
    borderRadius: radius.full,
  },
  calorieTrack: {
    height: 8,
    borderRadius: radius.full,
    overflow: "hidden",
    gap: 2,
    marginTop: 2,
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
