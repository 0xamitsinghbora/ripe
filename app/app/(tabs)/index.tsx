import HomeCheckIn from "@/components/home/HomeCheckIn";
import HomeJourneyCard from "@/components/home/HomeJourneyCard";
import HomeDaySelector from "@/components/home/HomeDaySelector";
import HomeHeader from "@/components/home/HomeHeader";
import HomeMacroSummary from "@/components/home/HomeMacroSummary";
import HomeMicroSummary from "@/components/home/HomeMicroSummary";
import HomeRecentlyLogged from "@/components/home/HomeRecentlyLogged";
import HomeMealPlanCard from "@/components/home/HomeMealPlanCard";
import HomeActivityCard from "@/components/home/HomeActivityCard";
import HydrationCard from "@/components/nutrition/HydrationCard";
import Carousel from "@/components/ui/Carousel";
import SafetyNotice from "@/components/ui/SafetyNotice";
import useSafetyGate from "@/lib/body/useSafetyGate";
import SafeArea from "@/components/ui/SafeArea";
import { useMealPlan, useProfile, useWeekMeals } from "@/lib/db/hooks";
import { calculateDayTotals } from "@/lib/nutrition/calculateDayTotals";
import { getProfileAdaptation } from "@/lib/nutrition/adaptation";
import { space } from "@/lib/ui/tokens";
import { getFirstDayOfWeek } from "@/lib/db/repositories/settingsRepository";
import HomeDayComplete from "@/components/home/HomeDayComplete";
import { dayOf } from "@/lib/progress/streaks";
import { addDays, getDay, startOfDay, startOfWeek } from "date-fns";
import { useState } from "react";
import { I18nManager, ScrollView, StyleSheet, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import { haptic } from "@/lib/ui/haptics";
import { useTranslation } from "@/lib/i18n";
import { useStoreReviewMoments } from "@/lib/review/storeReview";

export default function HomeScreen() {
  const { t } = useTranslation();
  const weekStartsOn = getFirstDayOfWeek();
  const profile = useProfile();
  const rollover = profile.data?.dayRolloverMinutes ?? 0;
  const activeDay = new Date(dayOf(Date.now(), rollover));
  const weekStart = startOfWeek(activeDay, { weekStartsOn });
  const todayIndex = (getDay(activeDay) - weekStartsOn + 7) % 7;
  const [selectedDay, setSelectedDay] = useState(todayIndex);
  const isToday = selectedDay === todayIndex;
  const selectedDate = addDays(weekStart, selectedDay);
  useStoreReviewMoments();

  const safety = useSafetyGate();
  const weekMeals = useWeekMeals();
  const hasMealPlan = useMealPlan() !== null;
  const dayMeals = weekMeals.at(selectedDay) ?? [];

  const weekTotalMacros = weekMeals.map((meals) =>
    meals.reduce(
      (acc, meal) => ({
        calories: acc.calories + (meal.totalMacros?.calories ?? 0),
        protein: acc.protein + (meal.totalMacros?.protein ?? 0),
        carbs: acc.carbs + (meal.totalMacros?.carbs ?? 0),
        fat: acc.fat + (meal.totalMacros?.fat ?? 0),
      }),
      { calories: 0, protein: 0, carbs: 0, fat: 0 }
    )
  );

  const dayTotals = calculateDayTotals(dayMeals);
  const adaptation = getProfileAdaptation(profile, dayMeals);

  /** Step the selected day; swipe left = next day (mirrored in RTL). */
  const stepDay = (dir: 1 | -1) => {
    setSelectedDay((d) => {
      const next = Math.min(6, Math.max(0, d + dir));
      if (next !== d) haptic.selection();
      return next;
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
        stepDay(left !== I18nManager.isRTL ? 1 : -1);
      });
  const stripSwipe = makeDaySwipe();
  const listSwipe = makeDaySwipe();

  return (
    <SafeArea edges={["top"]}>
      <HomeHeader
        isToday={isToday}
        onJumpToday={() => {
          haptic.selection();
          setSelectedDay(todayIndex);
        }}
      />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.scrollView}
        showsVerticalScrollIndicator={false}
      >
        <GestureDetector gesture={stripSwipe}>
          <View collapsable={false}>
            <HomeDaySelector
              selectedDay={selectedDay}
              setSelectedDay={setSelectedDay}
              weekTotalMacros={weekTotalMacros}
              hideRings={safety.hidesTargets}
            />
          </View>
        </GestureDetector>
        {isToday ? <HomeCheckIn /> : null}
        {isToday ? <HomeJourneyCard /> : null}
        {/* Safety gates (ISS-021/022): no targets, no plans; who guides them instead. */}
        {safety.gate !== undefined ? (
          <SafeArea edges={["left", "right"]} style={styles.notice}>
            <SafetyNotice gate={safety.gate} missedPeriods={safety.missedPeriods} />
          </SafeArea>
        ) : (
          <>
            {/* New users: making a meal plan comes first. */}
            {hasMealPlan ? null : <HomeMealPlanCard date={selectedDate} />}
            <Carousel showIndicators labels={[t("nutrition.calories"), t("nutrition.quality")]}>
              <HomeMacroSummary totalMacros={dayTotals.macros} />
              <HomeMicroSummary
                totalMicros={dayTotals.micros}
                dayIndex={selectedDay}
                fiberTarget={adaptation ? Math.round(adaptation.fiberBand.min) : undefined}
              />
            </Carousel>
          </>
        )}
        <GestureDetector gesture={listSwipe}>
          <View collapsable={false}>
            <HomeRecentlyLogged meals={dayMeals} hideNumbers={safety.hidesBodyNumbers} />
          </View>
        </GestureDetector>
        {/* Past days only: today isn't over, and a gated profile has no burn to measure. */}
        {selectedDay < todayIndex && safety.gate === undefined && (
          <HomeDayComplete day={startOfDay(selectedDate).getTime()} />
        )}
        <View style={styles.extras}>
          {hasMealPlan && !safety.hidesTargets ? <HomeMealPlanCard date={selectedDate} /> : null}
          <HydrationCard date={selectedDate} />
          {isToday ? <HomeActivityCard /> : null}
        </View>
      </ScrollView>
    </SafeArea>
  );
}

const styles = StyleSheet.create({
  scrollView: {
    flexGrow: 1,
    paddingBottom: space["2xl"],
  },
  notice: {
    flex: 0,
    backgroundColor: "transparent",
    paddingTop: space.lg,
  },
  extras: {
    paddingTop: space.xl,
    gap: space.md,
  },
});
