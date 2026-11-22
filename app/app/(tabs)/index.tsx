import HomeDaySelector from "@/components/home/HomeDaySelector";
import HomeHeader from "@/components/home/HomeHeader";
import HomeMacroSummary from "@/components/home/HomeMacroSummary";
import HomeMicroSummary from "@/components/home/HomeMicroSummary";
import HomeRecentlyLogged from "@/components/home/HomeRecentlyLogged";
import HomeMealPlanCard from "@/components/home/HomeMealPlanCard";
import HydrationCard from "@/components/nutrition/HydrationCard";
import Carousel from "@/components/ui/Carousel";
import SafeArea from "@/components/ui/SafeArea";
import { useWeekMeals } from "@/lib/db/hooks";
import { calculateDayTotals } from "@/lib/nutrition/calculateDayTotals";
import getColor from "@/lib/ui/getColor";
import { getFirstDayOfWeek } from "@/lib/db/repositories/settingsRepository";
import { getDay } from "date-fns";
import { LinearGradient } from "expo-linear-gradient";
import { useState } from "react";
import { ScrollView, StyleSheet, useWindowDimensions } from "react-native";

export default function HomeScreen() {
  const dimensions = useWindowDimensions();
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

  return (
    <SafeArea edges={["top"]}>
      <LinearGradient
        colors={[getColor("primaryLight", 0.75), getColor("background")]}
        style={[styles.gradient, { height: dimensions.height * 0.75 }]}
        pointerEvents="none"
      />
      <HomeHeader />
      <ScrollView
        contentContainerStyle={styles.scrollView}
        showsVerticalScrollIndicator={false}
      >
        <HomeDaySelector
          selectedDay={selectedDay}
          setSelectedDay={setSelectedDay}
          weekTotalMacros={weekTotalMacros}
        />
        <Carousel showIndicators>
          <HomeMacroSummary totalMacros={dayTotals.macros} />
          <HomeMicroSummary
            totalMicros={dayTotals.micros}
            dayIndex={selectedDay}
          />
        </Carousel>
        <HomeMealPlanCard />
        <HydrationCard />
        <HomeRecentlyLogged meals={dayMeals} />
      </ScrollView>
    </SafeArea>
  );
}

const styles = StyleSheet.create({
  gradient: {
    ...StyleSheet.absoluteFillObject,
  },
  scrollView: {
    flexGrow: 1,
    paddingBottom: 24,
  },
});
