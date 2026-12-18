import HomeCheckIn from "@/components/home/HomeCheckIn";
import HomeDailySummary from "@/components/home/HomeDailySummary";
import HomeDayComplete from "@/components/home/HomeDayComplete";
import HomeDaySelector from "@/components/home/HomeDaySelector";
import HomeJourneyCard, { useJourney } from "@/components/home/HomeJourneyCard";
import HomeMealPlanCard, { useNextPlanMeal } from "@/components/home/HomeMealPlanCard";
import HomeRecentlyLogged from "@/components/home/HomeRecentlyLogged";
import HomeStreakPill from "@/components/home/HomeStreakPill";
import HomeTrends from "@/components/home/HomeTrends";
import { canAddWater, HomeWaterBentoCard } from "@/components/home/HomeWaterAdd";
import HomeWorkoutCard from "@/components/home/HomeWorkoutCard";
import { useTabScreenBottomInset } from "@/components/tabs/constants";
import SafeArea from "@/components/ui/SafeArea";
import Title from "@/components/ui/Title";
import { useWorkoutSession } from "@/context/WorkoutSessionContext";
import { useMealPlan, useProfile, useRecentDaysMeals, useWorkoutPlan } from "@/lib/db/hooks";
import { getProfileAdaptation } from "@/lib/nutrition/adaptation";
import { calculateDayTotals } from "@/lib/nutrition/calculateDayTotals";
import useDayWater from "@/lib/nutrition/useDayWater";
import { getHomeGreeting } from "@/lib/progress/healthOsScore";
import { addLocalDays, dayOf } from "@/lib/progress/streaks";
import { useStoreReviewMoments } from "@/lib/review/storeReview";
import { haptic } from "@/lib/ui/haptics";
import { gutter, space } from "@/lib/ui/tokens";
import { dayRollover } from "@/shared/domain";
import { format, isSameDay } from "date-fns";
import { type ReactNode, useState } from "react";
import { type LayoutChangeEvent, ScrollView, StyleSheet, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";

const DAYS = 7;
/** Most extra room (dp) one gap between Home's first-screen cards takes. */
const MAX_EXTRA_GAP = 28;

export default function HomeScreen() {
  const bottomInset = useTabScreenBottomInset();
  const profile = useProfile();
  const rollover = dayRollover(profile.data);
  // The strip is the last seven days, today at the end: every day on it has
  // happened, so every day is worth tapping.
  const today = dayOf(Date.now(), rollover);
  const todayIndex = DAYS - 1;
  const [selectedDay, setSelectedDay] = useState(todayIndex);
  const isToday = selectedDay === todayIndex;
  const selectedDate = new Date(addLocalDays(today, selectedDay - todayIndex));
  useStoreReviewMoments();

  const weekMeals = useRecentDaysMeals(DAYS);
  const hasMealPlan = useMealPlan() !== null;
  const workoutPlan = useWorkoutPlan();
  const hasWorkoutPlan = Boolean(workoutPlan && workoutPlan.days.length > 0);
  const { workoutHistory } = useWorkoutSession();
  const water = useDayWater(selectedDate);
  const next = useNextPlanMeal(selectedDate);
  const hasJourney = useJourney() !== null;
  const dayMeals = weekMeals.at(selectedDay) ?? [];

  const weekTotalMacros = weekMeals.map((meals) => calculateDayTotals(meals).macros);

  const dayTotals = calculateDayTotals(dayMeals);
  const adaptation = getProfileAdaptation(profile, dayMeals);

  const trainedToday = isToday && workoutHistory.some((s) => isSameDay(s.startTime, selectedDate));
  const greeting = getHomeGreeting({
    isToday,
    hour: new Date().getHours(),
    hasFood: dayTotals.macros.calories > 0,
    overCalories:
      profile.targets.calories > 0 && dayTotals.macros.calories > profile.targets.calories + 150,
    trainedToday,
    waterMl: water.totalMl,
    pastDateLabel: format(selectedDate, "EEE, MMM d"),
    pastHighlightWord: format(selectedDate, "MMM d"),
  });

  const showPlanBanner = isToday && !hasMealPlan;
  const showWorkoutBento = isToday && hasWorkoutPlan;
  const showWaterBento = canAddWater(selectedDate);
  const hasBentoGrid = showPlanBanner || showWorkoutBento || showWaterBento;

  /** Step the selected day; swipe left = next day (mirrored in RTL). */
  const stepDay = (dir: 1 | -1) => {
    setSelectedDay((d) => {
      // Not past today: a day that hasn't happened has nothing to show.
      const to = Math.min(todayIndex, Math.max(0, d + dir));
      if (to !== d) haptic.selection();
      return to;
    });
  };

  // Horizontal swipe on the week strip and meal list changes day. Vertical
  // scroll wins as soon as the finger moves up/down.
  const makeDaySwipe = () =>
    Gesture.Pan()
      .runOnJS(true)
      .activeOffsetX([-24, 24])
      .failOffsetY([-12, 12])
      .onEnd((e) => {
        if (Math.abs(e.translationX) < 60 && Math.abs(e.velocityX) < 500) return;
        const left = e.translationX < 0;
        stepDay(left ? 1 : -1);
      });
  const stripSwipe = makeDaySwipe();
  const listSwipe = makeDaySwipe();

  // The trends either fit whole on the first screen or start just below it:
  // a section header peeking over the tab bar reads as clutter, not content.
  const [viewportH, setViewportH] = useState(0);
  const [stripEnd, setStripEnd] = useState(0);
  const [trendsH, setTrendsH] = useState(0);
  const [heights, setHeights] = useState<Record<string, number>>({});
  const measure = (key: string) => (e: LayoutChangeEvent) => {
    const h = e.nativeEvent.layout.height;
    setHeights((prev) => (prev[key] === h ? prev : { ...prev, [key]: h }));
  };
  const blocks = Object.values(heights).filter((h) => h > 0);
  const aboveEnd = stripEnd + blocks.reduce((sum, h) => sum + h, 0);
  const free = viewportH - aboveEnd;
  const pushTrends =
    isToday && viewportH > 0 && trendsH > 0 && aboveEnd + trendsH > viewportH && free > 0;
  // Past this, the spacing would look loose: let the trends peek instead.
  const perGap = pushTrends ? free / (blocks.length + 1) : 0;
  const extra = perGap <= MAX_EXTRA_GAP ? perGap : 0;
  /** A first-screen block: measured bare, then given its share of the room. */
  const slot = (key: string, children: ReactNode) => (
    <View style={{ marginTop: (heights[key] ?? 0) > 0 ? extra : 0 }} onLayout={measure(key)}>
      {children}
    </View>
  );

  return (
    <SafeArea testID="screen-tabs-index" edges={["top"]} style={styles.screen}>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={[styles.scrollView, { paddingBottom: bottomInset }]}
        showsVerticalScrollIndicator={false}
        onLayout={(e) => {
          setViewportH(e.nativeEvent.layout.height);
        }}
      >
        <SafeArea edges={["left", "right"]} style={styles.header}>
          <View style={styles.greetingWrap}>
            <Title
              variant="title1"
              highlight={greeting.highlight}
              highlightTone={greeting.tone}
            >
              {greeting.text}
            </Title>
          </View>
          {isToday ? <HomeStreakPill /> : null}
        </SafeArea>

        <GestureDetector gesture={stripSwipe}>
          <View
            collapsable={false}
            onLayout={(e) => {
              setStripEnd(e.nativeEvent.layout.y + e.nativeEvent.layout.height);
            }}
          >
            <HomeDaySelector
              today={today}
              selectedDay={selectedDay}
              setSelectedDay={setSelectedDay}
              weekTotalMacros={weekTotalMacros}
            />
          </View>
        </GestureDetector>

        {slot(
          "summary",
          <HomeDailySummary
            totalMacros={dayTotals.macros}
            totalMicros={dayTotals.micros}
            date={selectedDate}
            fiberTarget={adaptation ? Math.round(adaptation.fiberBand.min) : undefined}
          />,
        )}

        {slot(
          "bento",
          hasBentoGrid ? (
            <View style={styles.bentoSection}>
              {showPlanBanner ? <HomeMealPlanCard inset={false} /> : null}
              {showWorkoutBento || showWaterBento ? (
                <View style={styles.bentoRow}>
                  {showWorkoutBento ? (
                    <View style={styles.bentoCol}>
                      <HomeWorkoutCard inset={false} />
                    </View>
                  ) : null}
                  {showWaterBento ? <HomeWaterBentoCard date={selectedDate} /> : null}
                </View>
              ) : null}
            </View>
          ) : null,
        )}

        {slot(
          "meals",
          <GestureDetector gesture={listSwipe}>
            <View collapsable={false}>
              <HomeRecentlyLogged
                meals={dayMeals}
                mode={isToday ? "next" : "all"}
                next={next}
              />
            </View>
          </GestureDetector>,
        )}

        {slot("checkIn", isToday ? <HomeCheckIn /> : null)}

        {slot(
          "dayComplete",
          selectedDay < todayIndex ? (
            <HomeDayComplete day={selectedDate.getTime()} />
          ) : null,
        )}

        {slot(
          "journey",
          isToday && hasJourney ? (
            <SafeArea edges={["left", "right"]} style={styles.block}>
              <HomeJourneyCard />
            </SafeArea>
          ) : null,
        )}

        {isToday ? (
          <SafeArea
            edges={["left", "right"]}
            style={[styles.block, { marginTop: extra }]}
            onLayout={(e) => {
              setTrendsH(e.nativeEvent.layout.height);
            }}
          >
            <HomeTrends />
          </SafeArea>
        ) : null}
      </ScrollView>
    </SafeArea>
  );
}

const styles = StyleSheet.create({
  screen: {
    paddingTop: 0,
  },
  scrollView: {
    flexGrow: 1,
    paddingTop: space.xs,
    paddingBottom: space["2xl"],
  },
  header: {
    flex: 0,
    backgroundColor: "transparent",
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    paddingTop: space.xs,
    paddingBottom: space.sm,
  },
  greetingWrap: {
    flex: 1,
    minWidth: 0,
  },
  bentoSection: {
    paddingHorizontal: gutter,
    paddingTop: space.md,
    gap: space.md,
  },
  bentoRow: {
    flexDirection: "row",
    alignItems: "stretch",
    gap: space.md,
  },
  bentoCol: {
    flex: 1,
    minWidth: 0,
  },
  block: {
    flex: 0,
    backgroundColor: "transparent",
    paddingTop: space.md,
  },
});
