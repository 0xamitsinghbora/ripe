import React, { useMemo, useState } from "react";
import { microGapsForDay, proteinGap } from "@/lib/mealPlan/proteinGap";
import { type Href, useRouter } from "expo-router";
import { ScrollView, Share, StyleSheet, View } from "react-native";
import ListSection from "@/components/ui/ListSection";
import Switch from "@/components/ui/Switch";
import Button from "@/components/ui/Button";
import ErrorBanner from "@/components/ui/ErrorBanner";
import Skeleton from "@/components/ui/Skeleton";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import { Toast } from "@/components/ui/Toast";
import { useAllMeals, usePlanDay, useRecentPlanDays, useProfile } from "@/lib/db/hooks";
import { saveActiveMealPlan } from "@/lib/db/repositories/mealPlanRepository";
import { clearPlanMeal, markPlanMealEaten } from "@/lib/db/repositories/planLogRepository";
import { getAutopilotStaples, rememberPlanMealOutcome, toggleAutopilotStaple } from "@/lib/food/personal";
import { rebalanceDay } from "@/lib/mealPlan/rebalance";
import { ActivityIcon, ListChecksIcon, MoonStarIcon, PlaneIcon, SparklesIcon, UsersIcon } from "lucide-react-native";
import { generateSeasonalDrops } from "@/shared/planning/seasonalDrops";
import ListRow from "@/components/ui/ListRow";
import TravelSheet from "@/components/travel/TravelSheet";
import { buildHouseholdCookBrief, formatHouseholdCookText } from "@/shared/plans/household";
import {
  dayKey,
  planDayRefFor,
  planMealKey,
  replacePlanMeal,
  weeklyConsistency,
  withNavratriMode,
  withVratDate,
  type PlanDayKind,
  type PlanDayRef,
} from "@/lib/mealPlan/planDay";
import { prepTasksForEvening } from "@/lib/mealPlan/prep";
import useFoodName from "@/lib/mealPlan/useFoodName";
import WeekdayStrip from "./WeekdayStrip";
import { generateVratDay } from "@/lib/mealPlan/generateMealPlan";
import usePlanDayNutrition from "@/lib/mealPlan/usePlanDayNutrition";
import type { DietPlan, DietPlanMeal } from "@/shared/plans";
import { haptic } from "@/lib/ui/haptics";
import { gutter, radius, space } from "@/lib/ui/tokens";
import DietMealRow from "./DietMealRow";
import Carousel from "@/components/ui/Carousel";
import HomeMacroSummary from "@/components/home/HomeMacroSummary";
import HomeMicroSummary from "@/components/home/HomeMicroSummary";
import MealSwapModal, { type SwapTarget } from "./MealSwapModal";
import { getBudgetLabel } from "@/lib/mealPlan/labels";
import { currentAdaptationWeek, getProfileAdaptation } from "@/lib/nutrition/adaptation";
import { formatCurrency, getUserLocaleInfo } from "@/lib/units/localization";
import logError from "@/lib/utils/logError";
import { useTranslation } from "@/lib/i18n";

type Props = {
  plan: DietPlan;
};

const NUTRITION = "/app/(mealPlan)/nutrition" as Href;
const PREP = "/app/(mealPlan)/prep" as Href;

/**
 * An active meal plan: today's planned calories, macros, quality, fibre, sugar
 * and sodium as the Home cards (quality opens the full breakdown), then
 * today's meals as one list (tick off or swap each). Regenerate and the shopping list
 * (with budget tips) live in the screen header. Shared by the Diet tab and the
 * meal-plan screen.
 */
export default function DietPlanView({ plan }: Props) {
  const { t } = useTranslation();
  const router = useRouter();
  const profile = useProfile();
  const [swapTarget, setSwapTarget] = useState<SwapTarget | null>(null);
  const [travelOpen, setTravelOpen] = useState(false);
  const [staples, setStaples] = useState<string[]>(() => getAutopilotStaples());
  const seasonalDrops = useMemo(() => generateSeasonalDrops().slice(0, 10), []);

  // Read once per render: a plan left open past midnight moves on with the next one.
  const today = new Date();
  const todayKey = dayKey(today);
  const todayLog = usePlanDay(todayKey);
  const meals = useAllMeals();
  /** Today's mark; an eaten meal deleted from the log since reads as unmarked. */
  const statusOf = (key: string) => {
    const mark = todayLog[key];
    if (mark?.status !== "eaten" || !mark.mealId) return mark?.status;
    return meals.some((m) => m.id === mark.mealId && m.status !== "deleted") ? "eaten" : undefined;
  };
  const recentDays = useRecentPlanDays();
  const consistency = weeklyConsistency(plan, (key) => recentDays.get(key) ?? {}, today);

  // Any day of the week can be shown, to read, cook or swap ahead; today is
  // the default (ISS-065). A fast shows only itself.
  const todayRef = planDayRefFor(plan, today);
  const fasting = todayRef === "vrat";
  const [shownWeekday, setShownWeekday] = useState<number>();
  const ref: PlanDayRef = fasting ? "vrat" : (shownWeekday ?? today.getDay());
  const isToday = ref === todayRef;
  const { day, targetMacros, micros } = usePlanDayNutrition(plan, today, ref);
  const kind = day.kind;
  const kindLabels: Record<PlanDayKind, string> = {
    main: t("dietPlan.meatDayToday"),
    veg: t("dietPlan.vegDayToday"),
    vrat: t("dietPlan.vratDayToday"),
  };
  const hasVegDays = plan.days.some((d) => d.veg);
  const isWeek = plan.days.length === 7;
  const foodName = useFoodName();
  // Tonight's soaking, fermenting and curd setting for the next days (ISS-071).
  const prepTonight = prepTasksForEvening(plan, today);
  const prepSummary = prepTonight
    .map((task) => t(`prep.kind.${task.kind}`, { food: foodName(task.food) }))
    .join(" · ");
  // Vrat is an Indian practice: the switch is offered there (ISS-032).
  const offersVrat = getUserLocaleInfo(profile.data?.country).isIndianRegion;
  const [makingVrat, setMakingVrat] = useState(false);
  const [vratError, setVratError] = useState<{ message: string; kind: "vrat" | "navratri" } | null>(null);
  const setFasting = async (on: boolean) => {
    setVratError(null);
    if (!on || plan.vratDay) {
      saveActiveMealPlan(withVratDate(plan, today, on));
      haptic.selection();
      return;
    }
    // The vrat day is made the first time it's needed, then kept with the plan.
    setMakingVrat(true);
    try {
      const vratDay = await generateVratDay(plan, profile.data);
      saveActiveMealPlan(withVratDate({ ...plan, vratDay }, today, true));
      haptic.success();
    } catch (error) {
      logError("Vrat day generation failed", error);
      setVratError({ message: t("dietPlan.vratFailed"), kind: "vrat" });
    } finally {
      setMakingVrat(false);
    }
  };
  const setNavratri = async (on: boolean) => {
    setVratError(null);
    if (!on || plan.vratDay) {
      saveActiveMealPlan(withNavratriMode(plan, today, on));
      haptic.selection();
      return;
    }
    setMakingVrat(true);
    try {
      const vratDay = await generateVratDay(plan, profile.data);
      saveActiveMealPlan(withNavratriMode({ ...plan, vratDay }, today, true));
      haptic.success();
    } catch (error) {
      logError("Navratri mode generation failed", error);
      setVratError({ message: t("dietPlan.vratFailed"), kind: "navratri" });
    } finally {
      setMakingVrat(false);
    }
  };
  const currentWeek = currentAdaptationWeek(profile);
  const adaptation = getProfileAdaptation(profile, meals);
  const rampNote =
    plan.adaptationWeek !== undefined && plan.adaptationWeek < currentWeek
      ? t("dietPlan.rampReady", { planWeek: plan.adaptationWeek, currentWeek })
      : currentWeek < 4
        ? t("dietPlan.rampActive", { week: currentWeek })
        : undefined;
  const planTargets = {
    calories: Math.round(targetMacros.protein * 4 + targetMacros.carbs * 4 + targetMacros.fat * 9),
    protein: targetMacros.protein,
    carbs: targetMacros.carbs,
    fat: targetMacros.fat,
  };
  const marked = consistency.eaten + consistency.skipped > 0;

  // Under "Today's meals": the veg/non-veg day, the budget with its amount
  // (a tier name alone said nothing), and this week's follow-through.
  const subtitle = [
    ...(hasVegDays || fasting ? [t("dietPlan.todayIs", { day: kindLabels[kind] })] : []),
    getBudgetLabel(plan.monthlyBudget, profile.data?.country),
    ...(marked ? [t("dietPlan.weekPercent", { percent: consistency.percent })] : []),
  ].join(" · ");

  // The budget couldn't buy the targets: the header's "₹1,000 / mo" mustn't read as if it fits.
  const overBudget = plan.budgetAnalysis?.overBudget;
  const overBudgetNote = overBudget
    ? t("dietPlan.overBudget", {
        cost: formatCurrency(overBudget.dailyCost * 30, profile.data?.country),
        budget: formatCurrency(overBudget.dailyBudget * 30, profile.data?.country),
      })
    : undefined;

  // Said out loud when the day can't reach its protein (a vegan day with a soy allergy).
  // A vrat day can't take dal or chana, so it suggests vrat foods instead.
  const proteinShort = proteinGap(day.totalMacros.protein, targetMacros.protein);
  const proteinNote =
    proteinShort !== null
      ? t(kind === "vrat" ? "dietPlan.proteinShortVrat" : "dietPlan.proteinShort", {
          have: Math.round(day.totalMacros.protein),
          target: Math.round(targetMacros.protein),
          short: proteinShort,
        })
      : undefined;

  const microGaps = microGapsForDay(plan.dietaryPreference, day.nutrition);
  const b12Note = microGaps.veganB12Target !== undefined
    ? t("dietPlan.veganB12", { amount: microGaps.veganB12Target.toFixed(1) })
    : microGaps.vegB12Gap
      ? t("dietPlan.vegB12Gap", microGaps.vegB12Gap)
      : undefined;
  const ironNote = microGaps.ironGap ? t("dietPlan.ironGap", microGaps.ironGap) : undefined;

  const keys = day.meals.map((meal, index) => planMealKey(meal, index));
  const eatenCount = keys.filter((key) => statusOf(key) === "eaten").length;

  // After every log, today's meals still ahead make up the rest of the day:
  // a heavy lunch or a samosa makes dinner lighter, a skipped breakfast the
  // rest a little bigger. Worked out from the logs, never saved.
  const eatenKcal = meals
    .filter((m) => m.status === "done" && dayKey(new Date(m.createdAt)) === todayKey)
    .reduce((sum, m) => sum + (m.totalMacros?.calories ?? 0), 0);
  const rebalanced = isToday
    ? rebalanceDay({
        meals: day.meals,
        isAhead: (index) => statusOf(keys[index]) === undefined,
        eatenKcal,
        targetKcal: planTargets.calories,
      })
    : { meals: day.meals, scale: 1 };
  const shownMeals = rebalanced.meals;
  const rebalanceNote =
    rebalanced.scale === 1
      ? undefined
      : t(rebalanced.scale < 1 ? "dietPlan.rebalancedLess" : "dietPlan.rebalancedMore");

  const eat = (meal: DietPlanMeal, key: string) => {
    try {
      markPlanMealEaten(key, meal);
      rememberPlanMealOutcome(
        meal.foods.map((f) => f.name),
        "eaten",
        [...(meal.flavors ?? []), ...(meal.textures ?? [])],
      );
      haptic.success();
      Toast.show({
        text: t("dietPlan.mealLogged", { name: meal.name }),
        variant: "success",
      });
    } catch {
      Toast.show({ text: t("dietPlan.logFailed"), variant: "error" });
    }
  };

  const chooseSwap = (target: SwapTarget, meal: DietPlanMeal) => {
    const oldNames = new Set(target.meal.foods.map((f) => f.name));
    const newNames = new Set(meal.foods.map((f) => f.name));
    const tags = [...(target.meal.flavors ?? []), ...(target.meal.textures ?? [])];
    rememberPlanMealOutcome([...oldNames].filter((n) => !newNames.has(n)), "swappedOut", tags);
    rememberPlanMealOutcome([...newNames].filter((n) => !oldNames.has(n)), "swappedIn");
    // A saved recipe takes the slot it was swapped into.
    saveActiveMealPlan(replacePlanMeal(plan, target.ref, target.index, { ...meal, mealType: target.meal.mealType ?? meal.mealType }));
    setSwapTarget(null);
    haptic.success();
    Toast.show({
      text: t("dietPlan.swapped", { name: meal.name }),
      variant: "success",
    });
  };

  return (
    <>
      {/* Same cards as Home, for the planned day: calories and macros, then quality, fibre, sugar, sodium. */}
      <View style={styles.bleed}>
        <Carousel showIndicators>
          <HomeMacroSummary
            totalMacros={{ calories: day.totalCalories, ...day.totalMacros }}
            targets={planTargets}
            mode="total"
          />
          <HomeMicroSummary
            totalMicros={micros}
            href={NUTRITION}
            fiberTarget={day.nutrition?.fiberTarget ?? (adaptation ? Math.round(adaptation.fiberBand.min) : undefined)}
          />
        </Carousel>
      </View>

      {/* The full vitamins and minerals readout, also behind the quality card: easy to miss there (ISS-027). */}
      <ListSection>
        <ListRow
          icon={ActivityIcon}
          title={t("dietPlan.nutritionBreakdown")}
          subtitle={[
            t("dietPlan.nutritionBreakdownHint"),
            ...(plan.stepFloor ? [t("dietPlan.stepFloor", { steps: plan.stepFloor.toLocaleString() })] : []),
            ...(plan.weekendBankingApplied ? [t("dietPlan.weekendBankingActive")] : []),
          ].join(" · ")}
          onPress={() => {
            router.push(NUTRITION);
          }}
        />
        <ListRow
          icon={SparklesIcon}
          title={t("dietPlan.cravingImportTitle")}
          subtitle={t("dietPlan.cravingImportHint")}
          onPress={() => {
            router.push("/app/(mealPlan)/craving" as Href);
          }}
        />
      </ListSection>

      {seasonalDrops.length > 0 ? (
        <View style={styles.dropsSection}>
          <Text variant="headline" style={styles.dropsHeading}>
            {t("dietPlan.newThisWeekTitle")}
          </Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.dropsRow}>
            {seasonalDrops.map((drop) => (
              <Surface key={drop.id} padding="md" style={styles.dropCard}>
                <Text variant="subhead" numberOfLines={2} ellipsizeMode="tail">
                  {drop.name}
                </Text>
                <Text variant="caption" tone="textSecondary" numeric numberOfLines={1} ellipsizeMode="tail">
                  {drop.caloriesPerServing} kcal · {drop.proteinPerServing}g P · ₹{drop.estimatedCostInr}
                </Text>
              </Surface>
            ))}
          </ScrollView>
        </View>
      ) : null}

      {offersVrat ? (
        <View style={styles.vratGroup}>
          <ListSection>
            <ListRow
              icon={MoonStarIcon}
              title={t("dietPlan.fastingToday")}
              subtitle={makingVrat ? t("dietPlan.makingVrat") : t("dietPlan.fastingTodayHint")}
              trailing={
                makingVrat ? (
                  <Skeleton style={styles.vratSkeleton} />
                ) : (
                  <Switch
                    value={fasting}
                    disabled={makingVrat}
                    onValueChange={(on) => void setFasting(on)}
                    accessibilityLabel={t("dietPlan.fastingToday")}
                  />
                )
              }
            />
            <ListRow
              icon={MoonStarIcon}
              title={t("dietPlan.navratriTitle")}
              subtitle={t("dietPlan.navratriDesc")}
              trailing={
                makingVrat ? (
                  <Skeleton style={styles.vratSkeleton} />
                ) : (
                  <Switch
                    value={plan.navratriActive === true}
                    disabled={makingVrat}
                    onValueChange={(on) => void setNavratri(on)}
                    accessibilityLabel={t("dietPlan.navratriTitle")}
                  />
                )
              }
            />
          </ListSection>
          {vratError ? (
            <ErrorBanner
              message={vratError.message}
              actionLabel={t("dietPlan.tryAgain")}
              onAction={() => {
                void (vratError.kind === "navratri" ? setNavratri(true) : setFasting(true));
              }}
              onDismiss={() => {
                setVratError(null);
              }}
            />
          ) : null}
        </View>
      ) : null}

      {prepSummary ? (
        <ListSection>
          <ListRow
            icon={ListChecksIcon}
            title={t("dietPlan.prepTonight")}
            subtitle={prepSummary}
            onPress={() => {
              router.push(PREP);
            }}
          />
        </ListSection>
      ) : null}

      {profile.data?.travel?.active ? (
        <ListSection>
          <ListRow
            icon={PlaneIcon}
            title={t("travel.bannerTitle")}
            subtitle={t(`travel.food.${profile.data.travel.foodSetup}`)}
            onPress={() => {
              setTravelOpen(true);
            }}
          />
        </ListSection>
      ) : profile.data?.household?.enabled && profile.data.household.partner ? (() => {
        const brief = buildHouseholdCookBrief(
          shownMeals,
          plan.dietaryPreference,
          plan.allergies,
          planTargets.calories,
          profile.data.household.partner
        );
        return (
          <ListSection>
            <ListRow
              icon={UsersIcon}
              title={t("household.bannerTitle", { name: brief.partnerName, scale: brief.totalScale })}
              subtitle={t("household.bannerHint")}
              chevron={false}
              onPress={() => {
                router.push("/app/(settings)/household" as Href);
              }}
              trailing={
                <Button
                  size="sm"
                  variant="secondary"
                  onPress={() => {
                    void Share.share({ message: formatHouseholdCookText(brief) });
                  }}
                >
                  {t("household.shareBrief")}
                </Button>
              }
            />
          </ListSection>
        );
      })() : null}

      {isWeek && !fasting ? (
        <WeekdayStrip
          selected={ref === "vrat" ? today.getDay() : ref}
          today={today.getDay()}
          vegDays={plan.days.flatMap((d, weekday) => (d.veg ? [weekday] : []))}
          onSelect={(weekday) => {
            setShownWeekday(weekday === today.getDay() ? undefined : weekday);
          }}
        />
      ) : null}

      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <View style={styles.flex}>
            <Text variant="title2">
              {isToday ? t("dietPlan.todaysMeals") : t("dietPlan.dayMeals", { day: t(`meatDays.long.${WEEKDAY_KEYS[ref === "vrat" ? 0 : ref]}`) })}
            </Text>
            {subtitle ? (
              <Text variant="subhead" tone="textSecondary">
                {subtitle}
              </Text>
            ) : null}
            {overBudgetNote ? (
              <Text variant="subhead" tone="warning">
                {overBudgetNote}
              </Text>
            ) : null}
            {proteinNote ? (
              <Text variant="subhead" tone="warning">
                {proteinNote}
              </Text>
            ) : null}
            {b12Note ? (
              <Text variant="subhead" tone="textSecondary">
                {b12Note}
              </Text>
            ) : null}
            {ironNote ? (
              <Text variant="subhead" tone="warning">
                {ironNote}
              </Text>
            ) : null}
            {rebalanceNote ? (
              <Text variant="subhead" tone="textSecondary">
                {rebalanceNote}
              </Text>
            ) : null}
            {rampNote ? (
              <Text variant="subhead" tone="textSecondary">
                {rampNote}
              </Text>
            ) : null}
          </View>
          {isToday ? (
            <Text variant="subhead" tone="textSecondary" numeric>
              {t("dietPlan.mealsEaten", {
                eaten: eatenCount,
                total: day.meals.length,
              })}
            </Text>
          ) : null}
        </View>
        <ListSection>
          {shownMeals.map((meal, index) => {
            const key = keys[index];
            return (
              <DietMealRow
                key={key}
                meal={meal}
                index={index}
                status={isToday ? statusOf(key) : undefined}
                isStaple={staples.includes(meal.name.toLowerCase().trim())}
                onToggleStaple={() => {
                  const next = toggleAutopilotStaple(meal.name);
                  setStaples(next);
                  haptic.selection();
                }}
                onEat={
                  isToday
                    ? () => {
                        eat(meal, key);
                      }
                    : undefined
                }
                onUndo={() => {
                  clearPlanMeal(key);
                  haptic.selection();
                }}
                onRecipe={() => {
                  router.push({
                    pathname: "/app/(mealPlan)/recipe",
                    params: { day: String(day.ref), index: String(index) },
                  } as unknown as Href);
                }}
                onSwap={() => {
                  // Swaps are for the meal as planned, not today's resized portions.
                  setSwapTarget({
                    meal: day.meals[index],
                    index,
                    ref: day.ref,
                    kind: day.kind,
                    mealsPerDay: day.meals.length,
                  });
                }}
              />
            );
          })}
          <ListRow
            icon={SparklesIcon}
            title={t("dietPlan.cravingImportTitle")}
            subtitle={t("dietPlan.cravingImportHint")}
            onPress={() => {
              router.push("/app/(mealPlan)/craving" as Href);
            }}
          />
        </ListSection>

        {seasonalDrops.length > 0 ? (
          <View style={styles.dropsSection}>
            <Text variant="headline" style={styles.dropsHeading}>
              {t("dietPlan.newThisWeekTitle")}
            </Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.dropsRow}>
              {seasonalDrops.map((drop) => (
                <Surface key={drop.id} padding="md" style={styles.dropCard}>
                  <Text variant="subhead" numberOfLines={2} ellipsizeMode="tail">
                    {drop.name}
                  </Text>
                  <Text variant="caption" tone="textSecondary" numeric numberOfLines={1} ellipsizeMode="tail">
                    {drop.caloriesPerServing} kcal · {drop.proteinPerServing}g P · ₹{drop.estimatedCostInr}
                  </Text>
                </Surface>
              ))}
            </ScrollView>
          </View>
        ) : null}
      </View>

      <MealSwapModal
        plan={plan}
        profile={profile.data}
        target={swapTarget}
        onClose={() => {
          setSwapTarget(null);
        }}
        onChoose={chooseSwap}
      />
      <TravelSheet
        visible={travelOpen}
        onClose={() => {
          setTravelOpen(false);
        }}
      />
    </>
  );
}

/** `meatDays.long.*` keys by weekday (0 = Sunday). */
const WEEKDAY_KEYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"] as const;

const styles = StyleSheet.create({
  section: {
    gap: space.md,
  },
  bleed: {
    marginHorizontal: -gutter,
  },
  sectionHeader: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "flex-end",
    gap: space.md,
    paddingHorizontal: space.xs,
  },
  flex: {
    flex: 1,
    minWidth: 0,
  },
  vratGroup: {
    gap: space.sm,
  },
  vratSkeleton: {
    width: 48,
    height: 28,
    borderRadius: radius.full,
  },
  dropsSection: {
    gap: space.xs,
  },
  dropsHeading: {
    paddingHorizontal: space.xs,
  },
  dropsRow: {
    gap: space.sm,
    paddingHorizontal: space.xs,
  },
  dropCard: {
    width: 190,
    gap: 2,
  },
});
