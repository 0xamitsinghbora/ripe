import { useEffect, useMemo, useRef, useState } from "react";
import { Image } from "expo-image";
import {
  ArrowUpIcon,
  DumbbellIcon,
  HomeIcon,
  PlusIcon,
  SaladIcon,
  SoupIcon,
  SparklesIcon,
  UtensilsIcon,
  type LucideIcon,
} from "lucide-react-native";
import { Pressable, StyleSheet, View, useWindowDimensions } from "react-native";
import Animated, {
  type CSSAnimationKeyframes,
  Easing,
  FadeIn,
  FadeInDown,
  LinearTransition,
  ReduceMotion,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import AnimatedNumber from "@/components/ui/AnimatedNumber";
import ProgressRing from "@/components/ui/ProgressRing";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import getShadow from "@/lib/ui/getShadow";
import { haptic } from "@/lib/ui/haptics";
import { curves } from "@/lib/ui/theme";
import { continuousCurve, radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";

const appIcon = require("@/assets/images/icon.png") as number;

const VIRTUAL_PHONE_WIDTH = 320;
const VIRTUAL_PHONE_HEIGHT = 584;

const DAILY_TARGETS = {
  calories: 2150,
  protein: 145,
  carbs: 220,
  fat: 65,
} as const;

type DemoMeal = {
  id: string;
  prompt: string;
  title: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  quality: number;
  Icon: LucideIcon;
};

const DEMO_MEALS: readonly DemoMeal[] = [
  {
    id: "dal-roti",
    prompt: "2 roti, 1 katori dal & curd",
    title: "Dal, Roti & Curd",
    calories: 445,
    protein: 22,
    carbs: 64,
    fat: 11,
    quality: 84,
    Icon: SoupIcon,
  },
  {
    id: "paneer-bhurji",
    prompt: "Paneer bhurji & 2 phulka",
    title: "Paneer Bhurji & Phulka",
    calories: 510,
    protein: 34,
    carbs: 44,
    fat: 22,
    quality: 90,
    Icon: UtensilsIcon,
  },
  {
    id: "oats-eggs",
    prompt: "Masala oats & 2 eggs",
    title: "Masala Oats & Eggs",
    calories: 390,
    protein: 26,
    carbs: 46,
    fat: 11,
    quality: 94,
    Icon: SaladIcon,
  },
];

const INITIAL_MEAL_IDS = [DEMO_MEALS[1].id, DEMO_MEALS[0].id];

const EASE_OUT = Easing.bezierFn(...curves.out);

const cursorBlink: CSSAnimationKeyframes = {
  "0%": { opacity: 1 },
  "55%": { opacity: 1 },
  "60%": { opacity: 0.15 },
  "100%": { opacity: 0.15 },
};

const BAR_SPRING = { duration: 420, dampingRatio: 1, reduceMotion: ReduceMotion.System } as const;

function AnimatedBarFill({ ratio, tint }: { ratio: number; tint: string }) {
  const reduceMotion = useReducedMotion();
  const fill = useSharedValue(Math.min(1, Math.max(0, ratio)));

  useEffect(() => {
    const target = Math.min(1, Math.max(0, ratio));
    fill.set(reduceMotion ? target : withSpring(target, BAR_SPRING));
  }, [fill, ratio, reduceMotion]);

  const fillStyle = useAnimatedStyle(() => ({
    width: `${fill.get() * 100}%`,
  }));

  return (
    <Animated.View
      style={[{ height: "100%", backgroundColor: tint, borderRadius: radius.full }, fillStyle]}
    />
  );
}

function AnimatedSegment({ pct, tint }: { pct: number; tint: string }) {
  const reduceMotion = useReducedMotion();
  const widthPct = useSharedValue(Math.min(100, Math.max(0, pct)));

  useEffect(() => {
    const target = Math.min(100, Math.max(0, pct));
    widthPct.set(reduceMotion ? target : withSpring(target, BAR_SPRING));
  }, [pct, reduceMotion, widthPct]);

  const segmentStyle = useAnimatedStyle(() => ({
    width: `${widthPct.get()}%`,
  }));

  return <Animated.View style={[{ height: "100%", backgroundColor: tint }, segmentStyle]} />;
}

function MiniMacroStat({
  label,
  value,
  target,
  tint,
}: {
  label: string;
  value: number;
  target: number;
  tint: string;
}) {
  const { color } = useColors();
  return (
    <View style={styles.macroStat}>
      <Text variant="caption" tone="textSecondary" numberOfLines={1}>
        {label}
      </Text>
      <AnimatedNumber value={value} suffix="g" variant="subhead" weight="600" />
      <View style={[styles.macroTrack, { backgroundColor: color("fill") }]}>
        <AnimatedBarFill ratio={target > 0 ? value / target : 0} tint={tint} />
      </View>
    </View>
  );
}

/**
 * Slender, live phone preview of Ripe's Today screen. Auto-plays a meal log
 * sequence on mount and lets the user tap the preview to log the next meal.
 */
export default function WelcomeLivePreview() {
  const { color, scheme } = useColors();
  const reduceMotion = useReducedMotion();
  const { width, height } = useWindowDimensions();

  // Fit inside both width and height so the phone keeps realistic slender
  // smartphone proportions (~9:16.5) on compact and tall screens alike.
  const maxVisualWidth = Math.min(Math.max(width * 0.65, 200), 268);
  const maxVisualHeight = Math.min(Math.max(height * 0.57, 340), 485);
  const scale = Math.min(
    maxVisualWidth / VIRTUAL_PHONE_WIDTH,
    maxVisualHeight / VIRTUAL_PHONE_HEIGHT,
  );
  const scaledWidth = Math.round(VIRTUAL_PHONE_WIDTH * scale);
  const scaledHeight = Math.round(VIRTUAL_PHONE_HEIGHT * scale);

  const [interactive, setInteractive] = useState(false);
  const [loggedIds, setLoggedIds] = useState<string[]>(() => (reduceMotion ? INITIAL_MEAL_IDS : []));
  const [typingText, setTypingText] = useState("");

  const submitScale = useSharedValue(1);
  const submitButtonStyle = useAnimatedStyle(() => ({
    transform: [{ scale: submitScale.get() }],
  }));

  const triggerSubmitPulse = () => {
    if (reduceMotion) return;
    submitScale.set(
      withSequence(
        withTiming(0.86, { duration: 75 }),
        withSpring(1, { duration: 240, dampingRatio: 0.75, reduceMotion: ReduceMotion.System }),
      ),
    );
  };

  const pulseRef = useRef(triggerSubmitPulse);
  pulseRef.current = triggerSubmitPulse;

  useEffect(() => {
    if (reduceMotion) {
      setLoggedIds(INITIAL_MEAL_IDS);
      setTypingText("");
      return;
    }
    if (interactive) return;

    let cancelled = false;
    const timers = new Set<ReturnType<typeof setTimeout>>();

    const after = (ms: number, fn: () => void) => {
      const id = setTimeout(() => {
        timers.delete(id);
        if (!cancelled) fn();
      }, ms);
      timers.add(id);
    };

    const typeMeal = (meal: DemoMeal, startAtMs: number, onLogged: () => void) => {
      after(startAtMs, () => {
        setTypingText("");
      });
      const charDelay = 30;
      for (let i = 1; i <= meal.prompt.length; i++) {
        after(startAtMs + i * charDelay, () => {
          setTypingText(meal.prompt.slice(0, i));
        });
      }
      const typedAt = startAtMs + meal.prompt.length * charDelay;
      after(typedAt + 220, () => {
        pulseRef.current();
      });
      after(typedAt + 340, () => {
        setTypingText("");
        setLoggedIds((prev) => (prev.includes(meal.id) ? prev : [meal.id, ...prev]));
        onLogged();
      });
    };

    const runCycle = () => {
      setLoggedIds([]);
      setTypingText("");

      typeMeal(DEMO_MEALS[0], 450, () => {
        typeMeal(DEMO_MEALS[1], 1050, () => {
          typeMeal(DEMO_MEALS[2], 1050, () => {
            after(2800, () => {
              runCycle();
            });
          });
        });
      });
    };

    runCycle();

    return () => {
      cancelled = true;
      timers.forEach((id) => {
        clearTimeout(id);
      });
      timers.clear();
    };
  }, [interactive, reduceMotion]);

  const loggedMeals = useMemo(
    () =>
      loggedIds
        .map((id) => DEMO_MEALS.find((m) => m.id === id))
        .filter((m): m is DemoMeal => m !== undefined),
    [loggedIds],
  );

  const totals = useMemo(() => {
    return loggedMeals.reduce(
      (acc, meal) => ({
        calories: acc.calories + meal.calories,
        protein: acc.protein + meal.protein,
        carbs: acc.carbs + meal.carbs,
        fat: acc.fat + meal.fat,
      }),
      { calories: 0, protein: 0, carbs: 0, fat: 0 },
    );
  }, [loggedMeals]);

  const caloriesLeft = Math.max(0, DAILY_TARGETS.calories - totals.calories);
  const quality =
    loggedMeals.length > 0
      ? Math.round(loggedMeals.reduce((sum, m) => sum + m.quality, 0) / loggedMeals.length)
      : 0;

  const proteinPct = Math.min(100, ((totals.protein * 4) / DAILY_TARGETS.calories) * 100);
  const carbsPct = Math.min(100 - proteinPct, ((totals.carbs * 4) / DAILY_TARGETS.calories) * 100);
  const fatPct = Math.min(100 - proteinPct - carbsPct, ((totals.fat * 9) / DAILY_TARGETS.calories) * 100);

  const handleTapPhone = () => {
    haptic.selection();
    setInteractive(true);
    setTypingText("");

    const nextMeal = DEMO_MEALS.find((m) => !loggedIds.includes(m.id));
    if (nextMeal) {
      triggerSubmitPulse();
      setLoggedIds((prev) => [nextMeal.id, ...prev]);
    } else {
      setLoggedIds([]);
    }
  };

  const isTyping = typingText.length > 0;
  const bezelBg = scheme === "dark" ? color("surfaceRaised") : color("text");

  return (
    <Animated.View
      entering={reduceMotion ? undefined : FadeIn.duration(280).easing(EASE_OUT)}
      style={styles.stage}
    >
      <View
        pointerEvents="none"
        style={[
          styles.ambientGlow,
          {
            width: scaledWidth + 28,
            backgroundColor: color("accentSoft"),
            opacity: scheme === "dark" ? 0.24 : 0.72,
          },
        ]}
      />

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Interactive Ripe preview. Tap to log a sample meal."
        onPress={handleTapPhone}
        style={[styles.scaledBox, { width: scaledWidth, height: scaledHeight }]}
      >
        <View
          style={[
            styles.bezel,
            {
              width: VIRTUAL_PHONE_WIDTH,
              height: VIRTUAL_PHONE_HEIGHT,
              backgroundColor: bezelBg,
              borderColor: color("text", scheme === "dark" ? 0.14 : 0.12),
              transform: [{ scale }],
              ...(scheme === "dark" ? null : getShadow("overlay")),
            },
          ]}
        >
          <View style={[styles.screen, { backgroundColor: color("bg") }]}>
            {/* Status bar + Dynamic Island */}
            <View style={styles.statusBar}>
              <Text variant="caption" weight="600">
                9:41
              </Text>
              <View style={[styles.island, { backgroundColor: color("black") }]} />
              <View style={styles.statusIcons}>
                <View style={[styles.signalBar, styles.signalShort, { backgroundColor: color("text") }]} />
                <View style={[styles.signalBar, styles.signalTall, { backgroundColor: color("text") }]} />
                <View style={[styles.batteryOuter, { borderColor: color("textTertiary") }]}>
                  <View style={[styles.batteryFill, { backgroundColor: color("text") }]} />
                </View>
              </View>
            </View>

            {/* Phone app header — the only Ripe mark on this screen */}
            <View style={styles.phoneHeader}>
              <View style={styles.phoneBrand}>
                <Image
                  source={appIcon}
                  style={[styles.miniIcon, { backgroundColor: color("fill") }]}
                  contentFit="cover"
                  accessibilityIgnoresInvertColors
                />
                <Text variant="headline">Ripe</Text>
              </View>
              <Text variant="caption" weight="600" tone="textSecondary">
                Today
              </Text>
            </View>

            {/* Daily Summary Card */}
            <Surface padding="none">
              <View style={styles.summaryTop}>
                <View style={styles.caloriesRow}>
                  <View style={styles.caloriesLeftWrap}>
                    <AnimatedNumber value={caloriesLeft} variant="title1" />
                    <Text variant="caption" tone="textTertiary">
                      kcal left
                    </Text>
                  </View>

                  <View style={styles.qualityWrap}>
                    <ProgressRing
                      progress={quality / 100}
                      size={38}
                      strokeWidth={3.5}
                      color={color("success")}
                    >
                      <Text
                        variant="caption"
                        weight="700"
                        numeric
                        tone={quality > 0 ? "text" : "textTertiary"}
                      >
                        {quality > 0 ? quality : "–"}
                      </Text>
                    </ProgressRing>
                    <Text variant="caption" tone="textSecondary">
                      Quality
                    </Text>
                  </View>
                </View>

                <View style={[styles.calorieTrack, { backgroundColor: color("fill") }]}>
                  <AnimatedSegment pct={proteinPct} tint={color("protein")} />
                  <AnimatedSegment pct={carbsPct} tint={color("carbs")} />
                  <AnimatedSegment pct={fatPct} tint={color("fat")} />
                </View>
              </View>

              <View style={[styles.hairline, { backgroundColor: color("border") }]} />

              <View style={styles.macrosRow}>
                <MiniMacroStat
                  label="Protein"
                  value={totals.protein}
                  target={DAILY_TARGETS.protein}
                  tint={color("protein")}
                />
                <MiniMacroStat
                  label="Carbs"
                  value={totals.carbs}
                  target={DAILY_TARGETS.carbs}
                  tint={color("carbs")}
                />
                <MiniMacroStat
                  label="Fat"
                  value={totals.fat}
                  target={DAILY_TARGETS.fat}
                  tint={color("fat")}
                />
              </View>
            </Surface>

            {/* Live Quick-Log Prompt Bar */}
            <View
              style={[
                styles.promptBar,
                {
                  backgroundColor: color("surface"),
                  borderColor: isTyping ? color("accent") : color("border"),
                  ...(scheme === "dark" ? null : getShadow("card")),
                },
              ]}
            >
              <SparklesIcon size={14} color={color("accent")} />
              <View style={styles.promptTextWrap}>
                {isTyping ? (
                  <View style={styles.typingLine}>
                    <Text variant="subhead" weight="500" numberOfLines={1} style={styles.shrink}>
                      {typingText}
                    </Text>
                    <Animated.View
                      style={[
                        styles.cursor,
                        {
                          backgroundColor: color("accent"),
                          animationName: cursorBlink,
                          animationDuration: reduceMotion ? 1 : "900ms",
                          animationIterationCount: reduceMotion ? 1 : "infinite",
                        },
                      ]}
                    />
                  </View>
                ) : (
                  <Text variant="subhead" tone="textTertiary" numberOfLines={1}>
                    What did you eat?
                  </Text>
                )}
              </View>
              <Animated.View
                style={[
                  styles.sendCircle,
                  { backgroundColor: isTyping ? color("accent") : color("fill") },
                  submitButtonStyle,
                ]}
              >
                <ArrowUpIcon
                  size={13}
                  strokeWidth={2.5}
                  color={isTyping ? color("onAccent") : color("textTertiary")}
                />
              </Animated.View>
            </View>

            {/* Logged Meals */}
            <View style={styles.mealsSection}>
              <Text variant="overline" tone="textSecondary">
                Meals
              </Text>
              <Surface padding="none">
                {loggedMeals.length === 0 ? (
                  <View style={styles.emptyFeed}>
                    <View style={[styles.mealTile, { backgroundColor: color("fill") }]}>
                      <UtensilsIcon size={14} color={color("textTertiary")} />
                    </View>
                    <View style={styles.mealInfo}>
                      <Text variant="subhead" weight="500" tone="textSecondary">
                        Tap to log a meal
                      </Text>
                      <Text variant="caption" tone="textTertiary">
                        Calories & macros update live
                      </Text>
                    </View>
                  </View>
                ) : (
                  loggedMeals.map((meal, index) => {
                    const Icon = meal.Icon;
                    return (
                      <Animated.View
                        key={meal.id}
                        entering={
                          reduceMotion
                            ? undefined
                            : FadeInDown.duration(220).easing(EASE_OUT)
                        }
                        layout={
                          reduceMotion
                            ? undefined
                            : LinearTransition.springify().damping(24).stiffness(220)
                        }
                      >
                        {index > 0 ? (
                          <View style={[styles.feedDivider, { backgroundColor: color("border") }]} />
                        ) : null}
                        <View style={styles.mealRow}>
                          <View style={[styles.mealTile, { backgroundColor: color("accentSoft") }]}>
                            <Icon size={14} color={color("accent")} />
                          </View>
                          <View style={styles.mealInfo}>
                            <Text variant="subhead" weight="600" numberOfLines={1}>
                              {meal.title}
                            </Text>
                            <Text variant="caption" tone="textSecondary" numeric numberOfLines={1}>
                              {`P ${meal.protein}g · C ${meal.carbs}g · F ${meal.fat}g`}
                            </Text>
                          </View>
                          <View style={styles.mealRight}>
                            <Text variant="subhead" weight="700" numeric>
                              {meal.calories}
                            </Text>
                            <Text variant="caption" tone="textTertiary">
                              kcal
                            </Text>
                          </View>
                        </View>
                      </Animated.View>
                    );
                  })
                )}
              </Surface>
            </View>

            {/* Bottom app tab bar */}
            <View
              style={[
                styles.tabBar,
                {
                  backgroundColor: color("surface"),
                  borderTopColor: color("border"),
                },
              ]}
            >
              <View style={styles.tabItem}>
                <HomeIcon size={16} color={color("text")} />
                <Text variant="caption" weight="600">
                  Home
                </Text>
              </View>
              <View style={styles.tabItem}>
                <UtensilsIcon size={16} color={color("textTertiary")} />
                <Text variant="caption" tone="textTertiary">
                  Diet
                </Text>
              </View>
              <View style={styles.tabItem}>
                <DumbbellIcon size={16} color={color("textTertiary")} />
                <Text variant="caption" tone="textTertiary">
                  Train
                </Text>
              </View>
              <View style={[styles.tabPlus, { backgroundColor: color("accent") }]}>
                <PlusIcon size={16} strokeWidth={2.5} color={color("onAccent")} />
              </View>
            </View>
          </View>
        </View>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  stage: {
    alignItems: "center",
    justifyContent: "center",
  },
  ambientGlow: {
    position: "absolute",
    top: -space.xs,
    bottom: -space.xs,
    borderRadius: radius.xl,
    ...continuousCurve,
  },
  scaledBox: {
    alignItems: "center",
    justifyContent: "center",
  },
  bezel: {
    borderRadius: radius.xl,
    ...continuousCurve,
    borderWidth: 1,
    padding: space.sm,
  },
  screen: {
    flex: 1,
    borderRadius: radius.lg,
    ...continuousCurve,
    overflow: "hidden",
    paddingHorizontal: space.md,
    paddingTop: space.sm,
    gap: space.sm,
  },
  statusBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: space.xs,
  },
  island: {
    width: 64,
    height: 16,
    borderRadius: radius.full,
  },
  statusIcons: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 2,
  },
  signalBar: {
    width: 2.5,
    borderRadius: radius.full,
  },
  signalShort: {
    height: 5,
  },
  signalTall: {
    height: 8,
  },
  batteryOuter: {
    width: 15,
    height: 9,
    borderRadius: radius.sm,
    borderWidth: 1,
    padding: 1.5,
    marginStart: 2,
  },
  batteryFill: {
    flex: 1,
    borderRadius: radius.full,
  },
  phoneHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 2,
  },
  phoneBrand: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
  },
  miniIcon: {
    width: 20,
    height: 20,
    borderRadius: radius.sm,
  },
  summaryTop: {
    paddingHorizontal: space.md,
    paddingTop: space.sm,
    paddingBottom: space.sm,
    gap: space.sm,
  },
  caloriesRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  caloriesLeftWrap: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: space.xs,
  },
  qualityWrap: {
    alignItems: "center",
    gap: 1,
  },
  calorieTrack: {
    height: 8,
    borderRadius: radius.full,
    flexDirection: "row",
    overflow: "hidden",
  },
  hairline: {
    height: StyleSheet.hairlineWidth,
    marginHorizontal: space.md,
  },
  macrosRow: {
    flexDirection: "row",
    gap: space.md,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
  },
  macroStat: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  macroTrack: {
    height: 4,
    borderRadius: radius.full,
    overflow: "hidden",
    marginTop: 2,
  },
  promptBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    borderRadius: radius.md,
    ...continuousCurve,
    borderWidth: 1,
    paddingStart: space.md,
    paddingEnd: space.sm,
    paddingVertical: space.sm,
  },
  promptTextWrap: {
    flex: 1,
    minWidth: 0,
    justifyContent: "center",
  },
  typingLine: {
    flexDirection: "row",
    alignItems: "center",
  },
  shrink: {
    flexShrink: 1,
  },
  cursor: {
    width: 1.5,
    height: 14,
    borderRadius: radius.full,
    marginStart: 2,
  },
  sendCircle: {
    width: 24,
    height: 24,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
  },
  mealsSection: {
    gap: space.xs,
  },
  emptyFeed: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    paddingHorizontal: space.md,
    paddingVertical: space.md,
  },
  mealRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
  },
  feedDivider: {
    height: StyleSheet.hairlineWidth,
    marginStart: 48,
  },
  mealTile: {
    width: 28,
    height: 28,
    borderRadius: radius.sm,
    ...continuousCurve,
    alignItems: "center",
    justifyContent: "center",
  },
  mealInfo: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  mealRight: {
    alignItems: "flex-end",
  },
  tabBar: {
    marginTop: "auto",
    marginHorizontal: -space.md,
    paddingHorizontal: space.lg,
    paddingTop: space.sm,
    paddingBottom: space.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  tabItem: {
    alignItems: "center",
    gap: 2,
  },
  tabPlus: {
    width: 32,
    height: 32,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
  },
});
