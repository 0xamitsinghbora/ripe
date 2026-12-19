import { format, isSameDay } from "date-fns";
import { useRouter } from "expo-router";
import { ChartColumnIcon, EllipsisIcon, MoonStarIcon, RefreshCwIcon, UsersIcon, XIcon } from "lucide-react-native";
import { useState } from "react";
import { Share, StyleSheet, View } from "react-native";
import { eatPlanMealWithFeedback } from "@/components/mealPlan/eatPlanMeal";
import Button from "@/components/ui/Button";
import Chip from "@/components/ui/Chip";
import ListSection from "@/components/ui/ListSection";
import Popover, { type PopoverOption } from "@/components/ui/Popover";
import RoundButton from "@/components/ui/RoundButton";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import Title from "@/components/ui/Title";
import { useAllMeals, usePlanDay, useProfile } from "@/lib/db/hooks";
import { clearPlanMeal } from "@/lib/db/repositories/planLogRepository";
import { getFirstDayOfWeek } from "@/lib/db/repositories/settingsRepository";
import { weekDates } from "@/lib/mealPlan/foodTab";
import { dayKey, dietOfDay, planDayRefFor, planMealKey } from "@/lib/mealPlan/planDay";
import { proteinGapNote } from "@/lib/mealPlan/proteinGap";
import { rebalanceDay } from "@/lib/mealPlan/rebalance";
import useFastingMode from "@/lib/mealPlan/useFastingMode";
import usePlanDayNutrition from "@/lib/mealPlan/usePlanDayNutrition";
import { disableTravelMode } from "@/lib/travel/travelMode";
import { haptic } from "@/lib/ui/haptics";
import { space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { formatCurrency } from "@/lib/units/localization";
import { DAYS_PER_MONTH } from "@/shared/math";
import macrosToKcal from "@/shared/nutrition/macrosToKcal";
import type { DietPlan } from "@/shared/plans";
import { buildHouseholdCookBrief, formatHouseholdCookText } from "@/shared/plans/household";
import { kitchenRestricts } from "@/shared/plans/kitchen";
import DietFastingSheet, { FastingError } from "./DietFastingSheet";
import DietMealRow from "./DietMealRow";
import DietShortcuts from "./DietShortcuts";
import DietWeekStrip from "./DietWeekStrip";
import MealSwapSheet, { type SwapTarget } from "./MealSwapSheet";

type Props = {
  plan: DietPlan;
  /** On the Food tab the title is the screen's; elsewhere the header has it. */
  screenTitle?: boolean;
  /** Shown under the title, over the plan (a festival week). */
  notice?: React.ReactNode;
};

/** FD-07: one day of the plan, with a swap on every meal and shopping and prep one tap away. */
export default function DietPlanView({ plan, screenTitle, notice }: Props) {
  const { color } = useColors();
  const router = useRouter();
  const profile = useProfile();
  const meals = useAllMeals();
  const fasting = useFastingMode(plan);
  const [isFastingOpen, setIsFastingOpen] = useState(false);
  const [swapTarget, setSwapTarget] = useState<SwapTarget | null>(null);
  const today = new Date();
  const [picked, setPicked] = useState<Date>();
  const shown = picked ?? today;
  const isToday = isSameDay(shown, today);

  const { day, targetMacros } = usePlanDayNutrition(plan, shown, planDayRefFor(plan, shown));
  const log = usePlanDay(dayKey(shown));
  const statusOf = (key: string) => {
    const mark = log[key];
    if (mark?.status !== "eaten" || !mark.mealId) return mark?.status;
    return meals.some((m) => m.id === mark.mealId && m.status !== "deleted") ? "eaten" : undefined;
  };

  const keys = day.meals.map((meal, index) => planMealKey(meal, index));
  const targetKcal = Math.round(macrosToKcal(targetMacros));
  const rebalanced = isToday
    ? rebalanceDay({
        meals: day.meals,
        isAhead: (index) => statusOf(keys[index]) === undefined,
        eatenKcal: meals
          .filter((m) => m.status === "done" && dayKey(new Date(m.createdAt)) === dayKey(today))
          .reduce((sum, m) => sum + (m.totalMacros?.calories ?? 0), 0),
        targetKcal,
      })
    : { meals: day.meals, scale: 1 };

  const travel = profile.data?.travel?.active === true ? profile.data.travel : undefined;
  const overBudget = plan.budgetAnalysis?.overBudget;
  const notes = [
    rebalanced.scale < 1
      ? "The meals left are smaller, to fit what you've logged today."
      : rebalanced.scale > 1
        ? "The meals left are bigger, to reach today's target."
        : undefined,
    overBudget
      ? `This plan costs about ${formatCurrency(overBudget.dailyCost * DAYS_PER_MONTH)} a month, more than your ${formatCurrency(overBudget.dailyBudget * DAYS_PER_MONTH)}. It's the cheapest way we found to reach your protein and calories.`
      : undefined,
    proteinGapNote({
      have: day.totalMacros.protein,
      target: targetMacros.protein,
      mealCount: day.meals.length,
      diet: dietOfDay(plan, day.kind),
      isFasting: day.kind === "fasting",
      noKitchen: (travel !== undefined && travel.foodSetup !== "kitchen") || kitchenRestricts(profile.data?.kitchenAppliances),
    }),
  ].filter((note) => note !== undefined && note !== "");

  const dayName = isToday ? "Today" : format(shown, "EEEE");
  const dayKind =
    day.kind === "fasting" ? "Fasting day" : day.kind === "veg" && plan.days.some((d) => !d.veg) ? "Vegetarian day" : undefined;

  const partner = profile.data?.household?.enabled ? profile.data.household.partner : undefined;
  const menu: PopoverOption[] = [
    {
      Icon: MoonStarIcon,
      text: "Fasting",
      onPress: () => {
        setIsFastingOpen(true);
      },
    },
    ...(partner
      ? [
          {
            Icon: UsersIcon,
            text: "Share with the cook",
            onPress: () => {
              const brief = buildHouseholdCookBrief(rebalanced.meals, plan.dietaryPreference, plan.allergies, targetKcal, partner);
              void Share.share({ message: formatHouseholdCookText(brief) });
            },
          },
        ]
      : []),
    {
      Icon: RefreshCwIcon,
      text: "Make a new plan",
      onPress: () => {
        router.push("/app/(mealPlan)/generate");
      },
    },
  ];

  return (
    <View style={styles.stack}>
      <View style={styles.top}>
        {screenTitle ? (
          <Title size="screen" style={styles.grow}>
            Food
          </Title>
        ) : (
          <View style={styles.grow} />
        )}
        <RoundButton
          icon={ChartColumnIcon}
          label="Plan nutrition"
          onPress={() => {
            router.push("/app/(mealPlan)/nutrition");
          }}
        />
        <Popover width={220} options={menu} trigger={<RoundButton icon={EllipsisIcon} label="More options" />} />
      </View>

      {notice}

      {travel ? (
        <Surface tint="water" padding="lg" style={styles.travel}>
          <Text variant="subhead" weight="600" style={styles.grow}>
            Travel mode is on, with simpler meals
          </Text>
          <Button variant="text" size="sm" onPress={disableTravelMode}>
            Turn off
          </Button>
        </Surface>
      ) : null}

      <DietWeekStrip
        days={weekDates(today, getFirstDayOfWeek())}
        today={today}
        selected={shown}
        onSelect={(next) => {
          setPicked(isSameDay(next, today) ? undefined : next);
        }}
      />

      <View style={styles.heading}>
        <Text variant="title2" weight="800" accessibilityRole="header" style={styles.grow} numeric>
          {`${dayName} · ${Math.round(day.totalCalories).toLocaleString()} kcal`}
        </Text>
        <Text variant="caption" tone="textSecondary" numeric>
          {`Protein ${Math.round(day.totalMacros.protein)} g`}
        </Text>
      </View>
      {dayKind ? (
        <View style={styles.chips}>
          <Chip
            compact
            label={fasting.isFasting && isToday && !fasting.isNavratri ? "Fasting today" : dayKind}
            accessibilityRole="button"
            icon={fasting.isFasting && isToday && !fasting.isNavratri ? <XIcon size={14} color={color("text")} /> : undefined}
            accessibilityLabel={day.kind === "fasting" ? "Fasting. Change" : dayKind}
            onPress={() => {
              if (fasting.isFasting && isToday && !fasting.isNavratri) void fasting.set("fasting", false);
              else setIsFastingOpen(true);
            }}
          />
        </View>
      ) : null}

      <ListSection>
        {rebalanced.meals.map((meal, index) => {
          const key = keys[index];
          return (
            <DietMealRow
              key={key}
              meal={meal}
              index={index}
              status={statusOf(key)}
              onEat={
                isToday
                  ? () => {
                      eatPlanMealWithFeedback(key, meal);
                    }
                  : undefined
              }
              onUndo={
                isToday
                  ? () => {
                      clearPlanMeal(key);
                      haptic.selection();
                    }
                  : undefined
              }
              onRecipe={() => {
                router.push({ pathname: "/app/(mealPlan)/recipe", params: { day: String(day.ref), index: String(index) } });
              }}
              onSwap={() => {
                setSwapTarget({ meal: day.meals[index], index, ref: day.ref, kind: day.kind, mealsPerDay: day.meals.length });
              }}
            />
          );
        })}
      </ListSection>

      {notes.map((note) => (
        <Surface key={note} padding="lg">
          <Text variant="subhead" weight="500" tone="textSecondary">
            {note}
          </Text>
        </Surface>
      ))}
      {isFastingOpen ? null : <FastingError fasting={fasting} />}

      <DietShortcuts plan={plan} />

      <DietFastingSheet
        visible={isFastingOpen}
        fasting={fasting}
        onClose={() => {
          setIsFastingOpen(false);
        }}
      />
      <MealSwapSheet
        plan={plan}
        target={swapTarget}
        onClose={() => {
          setSwapTarget(null);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 14 },
  top: { flexDirection: "row", alignItems: "center", gap: space.sm },
  grow: { flex: 1, minWidth: 0 },
  travel: { flexDirection: "row", alignItems: "center", gap: space.sm },
  heading: { flexDirection: "row", alignItems: "baseline", gap: space.sm, paddingHorizontal: space.xs, marginTop: space.xs },
  chips: { flexDirection: "row" },
});
