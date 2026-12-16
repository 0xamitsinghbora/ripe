import HomeCheckIn from "@/components/home/HomeCheckIn";
import { useTabScreenBottomInset } from "@/components/tabs/constants";
import HomeDaySelector from "@/components/home/HomeDaySelector";
import HomeStreakPill from "@/components/home/HomeStreakPill";
import HomeJourneyCard, { useJourney } from "@/components/home/HomeJourneyCard";
import HomeDailySummary from "@/components/home/HomeDailySummary";
import HomeRecentlyLogged from "@/components/home/HomeRecentlyLogged";
import HomeMealPlanCard, { useNextPlanMeal } from "@/components/home/HomeMealPlanCard";
import HomeTrends from "@/components/home/HomeTrends";
import HomeWorkoutCard from "@/components/home/HomeWorkoutCard";
import SafeArea from "@/components/ui/SafeArea";
import { useMealPlan, useProfile, useRecentDaysMeals } from "@/lib/db/hooks";
import { calculateDayTotals } from "@/lib/nutrition/calculateDayTotals";
import { getProfileAdaptation } from "@/lib/nutrition/adaptation";
import { space } from "@/lib/ui/tokens";
import HomeDayComplete from "@/components/home/HomeDayComplete";
import { addLocalDays, dayOf } from "@/lib/progress/streaks";
import { type ReactNode, useState } from "react";
import { type LayoutChangeEvent, ScrollView, StyleSheet, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import { haptic } from "@/lib/ui/haptics";
import { useStoreReviewMoments } from "@/lib/review/storeReview";
import { dayRollover } from "@/shared/domain";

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
  const next = useNextPlanMeal(selectedDate);
  const hasJourney = useJourney() !== null;
  const dayMeals = weekMeals.at(selectedDay) ?? [];

  const weekTotalMacros = weekMeals.map((meals) => calculateDayTotals(meals).macros);

  const dayTotals = calculateDayTotals(dayMeals);
  const adaptation = getProfileAdaptation(profile, dayMeals);

  /** Step the selected day; swipe left = next day (mirrored in RTL). */
  const stepDay = (dir: 1 | -1) => {
    setSelectedDay((d) => {
      // Not past today: a day that hasn't happened has nothing to show.
      const to = Math.min(todayIndex, Math.max(0, d + dir));
      if (to !== d) haptic.selection();
      return to;
    });
  };

  // Horizontal swipe on the week strip and meal list changes day. Not on the
  // macro carousel, which scrolls horizontally itself. Vertical scroll wins
  // as soon as the finger moves up/down.
  // A gesture instance can attach to one detector only, hence the factory.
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
  // The room that leaves is shared out between the cards above, so the first
  // screen is evenly spaced instead of ending in a hole. Every height here is
  // measured without that extra room, so measuring can't feed back into it.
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
  const pushTrends = isToday && viewportH > 0 && trendsH > 0 && aboveEnd + trendsH > viewportH && free > 0;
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
    // No extra top padding: the week strip sits right under the status bar.
    <SafeArea testID="screen-tabs-index" edges={["top"]} style={styles.screen}>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={[styles.scrollView, { paddingBottom: bottomInset }]}
        showsVerticalScrollIndicator={false}
        onLayout={(e) => { setViewportH(e.nativeEvent.layout.height); }}
      >
        {/* The streak rides on the goal timeline; without one it gets its own corner. */}
        {isToday && !hasJourney ? (
          <SafeArea edges={["left", "right"]} style={styles.streakRow}>
            <HomeStreakPill />
          </SafeArea>
        ) : null}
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
        {/* No plan yet: making one is the most useful next step, so it sits high. */}
        {slot(
          "planBanner",
          isToday && !hasMealPlan ? (
            <View style={styles.block}>
              <HomeMealPlanCard />
            </View>
          ) : null,
        )}
        {slot(
          "meals",
          <GestureDetector gesture={listSwipe}>
            <View collapsable={false}>
              <HomeRecentlyLogged
                meals={dayMeals}
                // Today: only what's next (the summary already counts what's eaten;
                // the list is in Diet). A past day: what was eaten, to look back on.
                mode={isToday ? "next" : "all"}
                next={next}
              />
            </View>
          </GestureDetector>,
        )}
        {/* Today's training, under today's food: what to do today, in one line each. */}
        {slot("workout", isToday ? <HomeWorkoutCard /> : null)}
        {/* At most one prompt, after the meals: the plan update or the one thing the plan needs. */}
        {slot("checkIn", isToday ? <HomeCheckIn /> : null)}
        {/* Past days only: today isn't over. */}
        {slot(
          "dayComplete",
          selectedDay < todayIndex ? (
            <HomeDayComplete day={selectedDate.getTime()} />
          ) : null,
        )}
        {/* Progress, after today's actions: where the plan is headed, then the last 30 days. */}
        {slot(
          "journey",
          isToday && hasJourney ? (
            <SafeArea edges={["left", "right"]} style={styles.block}>
              <HomeJourneyCard accessory={<HomeStreakPill />} />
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
  block: {
    flex: 0,
    backgroundColor: "transparent",
    paddingTop: space.md,
  },
  streakRow: {
    flex: 0,
    backgroundColor: "transparent",
    alignItems: "flex-end",
  },
});
