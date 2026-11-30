import HomeCheckIn from "@/components/home/HomeCheckIn";
import HomeDaySelector from "@/components/home/HomeDaySelector";
import HomeHeader from "@/components/home/HomeHeader";
import HomeMacroSummary from "@/components/home/HomeMacroSummary";
import HomeMicroSummary from "@/components/home/HomeMicroSummary";
import HomeRecentlyLogged from "@/components/home/HomeRecentlyLogged";
import HomeMealPlanCard from "@/components/home/HomeMealPlanCard";
import HomeActivityCard from "@/components/home/HomeActivityCard";
import HydrationCard from "@/components/nutrition/HydrationCard";
import Carousel from "@/components/ui/Carousel";
import SafeArea from "@/components/ui/SafeArea";
import { useWeekMeals } from "@/lib/db/hooks";
import { calculateDayTotals } from "@/lib/nutrition/calculateDayTotals";
import { space } from "@/lib/ui/tokens";
import { getFirstDayOfWeek } from "@/lib/db/repositories/settingsRepository";
import { getDay } from "date-fns";
import { useState } from "react";
import { I18nManager, ScrollView, StyleSheet, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import { haptic } from "@/lib/ui/haptics";

export default function HomeScreen() {
  const weekStartsOn = getFirstDayOfWeek();
  const todayIndex = (getDay(new Date()) - weekStartsOn + 7) % 7;
  const [selectedDay, setSelectedDay] = useState(todayIndex);

  const weekMeals = useWeekMeals();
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
      <HomeHeader />
      <ScrollView
        contentContainerStyle={styles.scrollView}
        showsVerticalScrollIndicator={false}
      >
        <GestureDetector gesture={stripSwipe}>
          <View collapsable={false}>
            <HomeDaySelector
              selectedDay={selectedDay}
              setSelectedDay={setSelectedDay}
              weekTotalMacros={weekTotalMacros}
            />
          </View>
        </GestureDetector>
        <HomeCheckIn />
        <Carousel showIndicators>
          <HomeMacroSummary totalMacros={dayTotals.macros} />
          <HomeMicroSummary
            totalMicros={dayTotals.micros}
            dayIndex={selectedDay}
          />
        </Carousel>
        <GestureDetector gesture={listSwipe}>
          <View collapsable={false}>
            <HomeRecentlyLogged meals={dayMeals} />
          </View>
        </GestureDetector>
        <View style={styles.extras}>
          <HomeMealPlanCard />
          <HydrationCard />
          <HomeActivityCard />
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
  extras: {
    paddingTop: space.xl,
    gap: space.md,
  },
});
