import FestivalCard, { useFestivalWeek } from "@/components/festival/FestivalCard";
import HomeBreakfastCard from "@/components/home/HomeBreakfastCard";
import HomeCheckIn from "@/components/home/HomeCheckIn";
import HomeDailySummary from "@/components/home/HomeDailySummary";
import HomeDayComplete from "@/components/home/HomeDayComplete";
import HomeDaySelector from "@/components/home/HomeDaySelector";
import HomeFirstDay from "@/components/home/HomeFirstDay";
import HomeHeader from "@/components/home/HomeHeader";
import HomeMealPlanCard, { useNextPlanMeal } from "@/components/home/HomeMealPlanCard";
import HomeMiniCards from "@/components/home/HomeMiniCards";
import HomeQuickLog from "@/components/home/HomeQuickLog";
import HomeRecentlyLogged from "@/components/home/HomeRecentlyLogged";
import HomeWorkoutCard from "@/components/home/HomeWorkoutCard";
import SkinTodayCard from "@/components/skin/SkinTodayCard";
import { useTabScreenBottomInset } from "@/components/tabs/constants";
import { scheduleOnRN } from "react-native-worklets";
import OfflineNote from "@/components/ui/OfflineNote";
import SafeArea from "@/components/ui/SafeArea";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import { useAllMeals, useProfile, useRecentDaysMeals } from "@/lib/db/hooks";
import { greetingFor, isLateNight } from "@/lib/home/greeting";
import { calculateDayTotals } from "@/lib/nutrition/calculateDayTotals";
import { pauseEndedToday } from "@/lib/plans/pauseActions";
import { addLocalDays, dayOf, wakingDayEnd, wakingDayStart } from "@/lib/progress/streaks";
import { useVisitTime } from "@/lib/progress/useProgress";
import { useStoreReviewMoments } from "@/lib/review/storeReview";
import { haptic } from "@/lib/ui/haptics";
import { gutter, space } from "@/lib/ui/tokens";
import { formatLocalDate } from "@/lib/units/temporal";
import { dayRollover } from "@/shared/domain";
import { useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";

const DAYS = 7;

export default function HomeScreen() {
  const bottomInset = useTabScreenBottomInset();
  const rollover = dayRollover(useProfile().data);
  const now = useVisitTime();
  // The strip is the last seven days, today at the end: every day on it has
  // happened, so every day is worth tapping.
  const today = dayOf(now, rollover);
  const todayIndex = DAYS - 1;
  const [selectedDay, setSelectedDay] = useState(todayIndex);
  const [isWeekOpen, setIsWeekOpen] = useState(false);
  const isToday = selectedDay === todayIndex;
  const selectedDate = new Date(addLocalDays(today, selectedDay - todayIndex));
  useStoreReviewMoments();

  const allMeals = useAllMeals();
  const isFirstDay = allMeals.every((m) => m.status === "deleted");
  const weekMeals = useRecentDaysMeals(DAYS);
  const next = useNextPlanMeal(selectedDate);
  const festival = useFestivalWeek();
  // After 9 PM there's nothing left to plan: just log and go to sleep. A shift worker's day is still going.
  const isLate = isToday && rollover === 0 && isLateNight(new Date(now));

  const weekTotalMacros = weekMeals.map((meals) => calculateDayTotals(meals).macros);
  const start = wakingDayStart(selectedDate.getTime(), rollover);
  const end = wakingDayEnd(selectedDate.getTime(), rollover);
  // Every meal of the day, the ones still being read and the ones that failed too.
  const dayMeals = allMeals.filter((m) => m.createdAt >= start && m.createdAt < end);
  const dayMacros = weekTotalMacros[selectedDay];

  /** Step the selected day; swipe left = next day (mirrored in RTL). */
  const stepDay = (dir: 1 | -1) => {
    setSelectedDay((d) => {
      // Not past today: a day that hasn't happened has nothing to show.
      const to = Math.min(todayIndex, Math.max(0, d + dir));
      if (to !== d) haptic.selection();
      return to;
    });
  };

  // Horizontal swipe on the week strip changes day (on a meal it deletes).
  // Vertical scroll wins as soon as the finger moves up/down.
  const stripSwipe = Gesture.Pan()
      .activeOffsetX([-24, 24])
      .failOffsetY([-12, 12])
      .onEnd((e) => {
        if (Math.abs(e.translationX) < 60 && Math.abs(e.velocityX) < 500) return;
        const left = e.translationX < 0;
        scheduleOnRN(stepDay, left ? 1 : -1);
      });

  // Another day keeps the week open: it's the way back.
  const showWeek = !isFirstDay && (isWeekOpen || !isToday);
  const title = isToday
    ? greetingFor(new Date(now))
    : selectedDay === todayIndex - 1
      ? "Yesterday"
      : formatLocalDate(selectedDate, { weekday: "long" });
  const toggleWeek = () => {
    setIsWeekOpen(!showWeek);
    if (showWeek) setSelectedDay(todayIndex);
  };

  return (
    <SafeArea testID="screen-tabs-index" edges={["top"]} style={styles.screen}>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={[styles.scrollView, { paddingBottom: bottomInset }]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.column}>
          <HomeHeader
            date={selectedDate}
            title={title}
            isToday={isToday}
            week={isFirstDay ? undefined : { open: showWeek, onToggle: toggleWeek }}
          />

          {isToday ? (
            <OfflineNote hasWaitingPhoto={dayMeals.some((m) => m.status === "pending" && m.photoUri !== undefined)} />
          ) : null}

          {showWeek ? (
            <GestureDetector gesture={stripSwipe}>
              <View collapsable={false}>
                <HomeDaySelector
                  today={today}
                  selectedDay={selectedDay}
                  setSelectedDay={setSelectedDay}
                  weekTotalMacros={weekTotalMacros}
                />
              </View>
            </GestureDetector>
          ) : null}

          {isToday && pauseEndedToday(now) ? (
            <Surface padding="md">
              <Text weight="700">Welcome back. Your plan is on again.</Text>
            </Surface>
          ) : null}

          {isToday && !isFirstDay && !isLate && festival?.isOffer ? <FestivalCard week={festival} /> : null}

          <HomeDailySummary totalMacros={dayMacros} date={selectedDate} isFirstDay={isFirstDay} isLate={isLate} />

          {isFirstDay ? (
            <>
              <HomeFirstDay />
              {isToday ? <HomeQuickLog /> : null}
            </>
          ) : (
            <>
              <HomeMiniCards date={selectedDate} isToday={isToday} />
              {isToday ? <HomeQuickLog /> : null}
              {isLate ? <HomeBreakfastCard now={now} /> : null}
              {isToday && !isLate && next ? <HomeMealPlanCard next={next} /> : null}
              {isToday && !isLate ? <HomeWorkoutCard /> : null}
              {isToday && !isLate ? <SkinTodayCard /> : null}
              <HomeRecentlyLogged
                key={selectedDate.getTime()}
                meals={dayMeals}
                title={isToday ? "Eaten today" : "Eaten"}
              />
            </>
          )}

          {isToday && !isFirstDay && !isLate ? <HomeCheckIn /> : null}
          {isToday ? null : <HomeDayComplete day={selectedDate.getTime()} />}
        </View>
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
    paddingTop: space.sm,
  },
  column: {
    paddingHorizontal: gutter,
    gap: 14,
  },
});
