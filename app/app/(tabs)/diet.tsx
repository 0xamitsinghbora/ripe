import React, { useState } from "react";
import {
  Alert,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import {
  CheckIcon,
  CircleDollarSignIcon,
  DumbbellIcon,
  FlameIcon,
  InfoIcon,
  Loader2Icon,
  PlusIcon,
  RefreshCwIcon,
  SaladIcon,
  ScanBarcodeIcon,
  ShieldCheckIcon,
  SparklesIcon,
  TargetIcon,
  UtensilsIcon,
} from "lucide-react-native";
import Animated, {
  cancelAnimation,
  Easing,
  FadeIn,
  FadeInDown,
  FadeOut,
  FadeOutDown,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import AnimateableText from "react-native-animateable-text";

import { Href, useRouter } from "expo-router";
import {
  ScreenHeader,
  ScreenHeaderBackButton,
  ScreenHeaderButton,
  ScreenHeaderTitle,
} from "@/components/ui/screen/ScreenHeader";
import Text from "@/components/ui/Text";
import Title from "@/components/ui/Title";
import Description from "@/components/ui/Description";
import Button from "@/components/ui/Button";
import Card from "@/components/ui/Card";
import SafeArea from "@/components/ui/SafeArea";
import getColor from "@/lib/ui/getColor";
import resolveFontFamily from "@/lib/ui/resolveFontFamily";
import { useMealPlan, useProfile } from "@/lib/db/hooks";
import {
  logDietPlanMeal,
  saveActiveMealPlan,
} from "@/lib/db/repositories/mealPlanRepository";
import { generatePersonalizedMealPlan } from "@/lib/mealPlan/generateMealPlan";
import type {
  DietaryPreference,
  CulinaryPreference,
} from "@/lib/mealPlan/regionalDatabases";
import type { DietPlanMeal } from "@/lib/server/types";
import { getUserLocaleInfo } from "@/lib/units/localization";
import BarcodeScannerModal from "@/components/nutrition/BarcodeScannerModal";

const AnimatedLoaderIcon = Animated.createAnimatedComponent(Loader2Icon);

function LucideSpinner({ color, size = 18 }: { color: string; size?: number }) {
  const rotation = useSharedValue(0);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${rotation.value}deg` }],
  }));

  React.useEffect(() => {
    rotation.value = withRepeat(
      withTiming(360, { duration: 900, easing: Easing.linear }),
      -1,
      false
    );

    return () => {
      cancelAnimation(rotation);
      rotation.value = 0;
    };
  }, [rotation]);

  return (
    <AnimatedLoaderIcon
      style={animatedStyle}
      size={size}
      color={color}
      strokeWidth={2.5}
    />
  );
}

const localeInfo = getUserLocaleInfo();

const generationStages = [
  "Analyzing Caloric & Macro Targets for Goal...",
  "Applying Dietary Preference...",
  "Excluding Allergens (Lactose, Gluten, etc.)...",
  `Optimizing Localized Staples for Monthly Budget (${localeInfo.currencySymbol})...`,
  "Calculating Goal-Driven Portion Sizes in Grams...",
  "Meal Plan Ready!",
];

const stageChecklist = [
  "Caloric & Macro Calculation as per Goal",
  "Dietary Preference Filter",
  "Allergen Exclusion (Lactose, etc.)",
  "Budget-Optimized Ingredients",
  "Goal-Driven Portion Sizing in Grams",
];

export default function DietTabScreen() {
  const router = useRouter();
  const plan = useMealPlan();
  const profile = useProfile();
  const currentData = profile.data;

  const [loggedMealIds, setLoggedMealIds] = useState<Record<string, boolean>>({});
  const [barcodeScannerVisible, setBarcodeScannerVisible] = useState(false);

  // Generation state
  const [isGenerating, setIsGenerating] = useState(false);
  const [currentStageIdx, setCurrentStageIdx] = useState(0);
  const [completedChecklistCount, setCompletedChecklistCount] = useState(0);
  const progress = useSharedValue(0);

  const animatedProps = {
    progress: useAnimatedProps(() => ({
      text: `${Math.round(progress.value)}%`,
    })),
  };

  const progressIndicatorStyle = useAnimatedStyle(() => ({
    width: `${progress.value}%`,
  }));

  const currentGoal = plan?.goal ?? currentData?.goal ?? "maintain";
  const targetMacros = plan?.targetMacros ?? profile.targets;

  const goalBadge =
    currentGoal === "lose"
      ? { label: "Fat Loss & Cutting", Icon: FlameIcon }
      : currentGoal === "gain"
      ? { label: "Muscle Gain & Bulking", Icon: DumbbellIcon }
      : { label: "Recomp & Maintenance", Icon: TargetIcon };

  const handleStartGeneration = () => {
    setIsGenerating(true);
    setCurrentStageIdx(0);
    setCompletedChecklistCount(0);
    progress.value = 0;

    const dietaryPreference: DietaryPreference =
      (currentData?.dietaryPreference as DietaryPreference) ?? "none";
    const culinaryPreference: CulinaryPreference =
      (currentData?.culinaryPreference as CulinaryPreference) ?? "auto";

    const allergies = currentData?.allergies ?? ["none"];
    const monthlyBudget = currentData?.monthlyBudget ?? "moderate";

    let current = 0;
    const interval = setInterval(() => {
      current += 1;
      if (current < stageChecklist.length) {
        setCurrentStageIdx(current);
        setCompletedChecklistCount(current);
        progress.value = withTiming((current / stageChecklist.length) * 100, {
          duration: 350,
        });
      } else {
        clearInterval(interval);
        setCurrentStageIdx(stageChecklist.length);
        setCompletedChecklistCount(stageChecklist.length);
        progress.value = withTiming(100, { duration: 300 });

        void (async () => {
          try {
            const generated = await generatePersonalizedMealPlan({
              dietaryPreference,
              culinaryPreference,
              allergies,
              monthlyBudget,
              mealsPerDay: 3,
              targetCalories: profile.targets.calories,
              targetMacros: {
                protein: profile.targets.protein,
                fat: profile.targets.fat,
                carbs: profile.targets.carbs,
              },
              profile: currentData,
            });

            saveActiveMealPlan(generated);
            setIsGenerating(false);
          } catch {
            setIsGenerating(false);
            Alert.alert("Generation Failed", "Could not generate diet plan. Please try again.");
          }
        })();
      }
    }, 450);
  };

  const handleLogMeal = (meal: DietPlanMeal, index: number) => {
    const key = meal.id ?? `meal-${index}`;
    try {
      logDietPlanMeal(meal);
      setLoggedMealIds((prev) => ({ ...prev, [key]: true }));
      Alert.alert(
        "Meal Logged!",
        `"${meal.name}" has been logged to today's meals. Check your Home tab dashboard!`
      );
    } catch {
      Alert.alert("Error", "Could not log meal. Please try again.");
    }
  };

  // Generation loading screen
  if (isGenerating) {
    return (
      <View style={styles.generatingContainer}>
        <View style={styles.topContainer}>
          <AnimateableText
            animatedProps={animatedProps.progress}
            style={styles.progressText}
          />
          <Title size="28" style={styles.generatingTitle}>
            Creating your personalized diet plan
          </Title>
        </View>

        <View style={styles.bottomContainer}>
          <Animated.View
            key={currentStageIdx}
            entering={FadeInDown.duration(350)}
            exiting={FadeOutDown.duration(350)}
          >
            <Description style={styles.description}>
              {generationStages[currentStageIdx] ?? ""}
            </Description>
          </Animated.View>

          <View style={styles.recommendationsContainer}>
            <View style={styles.progressContainer}>
              <Animated.View
                style={[styles.progressIndicator, progressIndicatorStyle]}
              />
            </View>
            <Title size="18" style={styles.recommendationsTitle}>
              Plan Configuration
            </Title>
            {stageChecklist.map((item, i) => {
              const isCompleted = i < completedChecklistCount;
              const isLoading =
                i === completedChecklistCount && i < stageChecklist.length;

              return (
                <View key={i} style={styles.recommendationContainer}>
                  <Text size="16">&bull; {item}</Text>
                  <View style={styles.recommendationLoading}>
                    <Animated.View
                      key={isCompleted ? "done" : isLoading ? "load" : "wait"}
                      entering={FadeIn.duration(150)}
                      exiting={FadeOut.duration(150)}
                      style={styles.recommendationAnimatedContainer}
                    >
                      {isCompleted ? (
                        <CheckIcon
                          size={18}
                          strokeWidth={2.5}
                          color={getColor("primary")}
                        />
                      ) : isLoading ? (
                        <LucideSpinner color={getColor("primary")} />
                      ) : (
                        <View style={styles.recommendationPlaceholder} />
                      )}
                    </Animated.View>
                  </View>
                </View>
              );
            })}
          </View>
        </View>
      </View>
    );
  }

  // No meal plan yet: prompt to generate in this tab!
  if (!plan) {
    const dietaryLabel =
      currentData?.dietaryPreference === "vegetarian"
        ? "Vegetarian"
        : currentData?.dietaryPreference === "vegan"
        ? "Vegan"
        : "No Preference";

    const allergiesLabel =
      currentData?.allergies && currentData.allergies.length > 0 && !currentData.allergies.includes("none")
        ? `${currentData.allergies.join(", ")}-Free`
        : "No Allergies";

    return (
      <SafeArea edges={["top"]} style={styles.screen}>
        <ScreenHeader>
          <ScreenHeaderBackButton
            fallbackHref={"/app/(tabs)" as Href}
            onPress={() => {
              router.replace("/app/(tabs)" as Href);
            }}
          />
          <ScreenHeaderTitle title="Diet Plan" />
          <ScreenHeaderButton
            Icon={ScanBarcodeIcon}
            onPress={() => setBarcodeScannerVisible(true)}
          />
        </ScreenHeader>

        <ScrollView
          contentContainerStyle={styles.emptyScroll}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.emptyContainer}>
            <View style={styles.emptyIconCircle}>
              <UtensilsIcon size={40} color={getColor("primary")} />
            </View>
            <Title size="24" style={styles.emptyTitle}>
              Your Personalized Diet Plan
            </Title>
            <Text
              size="14"
              color={getColor("mutedForeground")}
              style={styles.emptySubtitle}
            >
              Generate your daily meals customized for your target calories, dietary preferences, allergies, and grocery budget.
            </Text>

            {/* Profile Overview Card */}
            <Card style={styles.profileSummaryCard}>
              <Title size="16" style={{ marginBottom: 8 }}>
                Profile Configured in Onboarding:
              </Title>
              <View style={styles.statGrid}>
                <View style={styles.statBox}>
                  <Text size="12" color={getColor("mutedForeground")}>
                    Daily Calorie Target
                  </Text>
                  <Text size="16" weight="700">
                    {profile.targets.calories} kcal
                  </Text>
                </View>
                <View style={styles.statBox}>
                  <Text size="12" color={getColor("mutedForeground")}>
                    Diet Preference
                  </Text>
                  <Text size="16" weight="700">
                    {dietaryLabel}
                  </Text>
                </View>
                <View style={styles.statBox}>
                  <Text size="12" color={getColor("mutedForeground")}>
                    Allergies
                  </Text>
                  <Text size="16" weight="700">
                    {allergiesLabel}
                  </Text>
                </View>
                <View style={styles.statBox}>
                  <Text size="12" color={getColor("mutedForeground")}>
                    Grocery Budget
                  </Text>
                  <Text size="16" weight="700">
                    {currentData?.monthlyBudget ?? "Moderate"}
                  </Text>
                </View>
              </View>
            </Card>

            <Button
              variant="primary"
              size="lg"
              style={styles.generateButton}
              onPress={handleStartGeneration}
            >
              <SparklesIcon size={18} color={getColor("background")} />
              <Text size="16" weight="600" color={getColor("background")}>
                Generate Diet Plan
              </Text>
            </Button>

            <Button
              variant="secondary"
              size="lg"
              style={{ width: "100%", borderRadius: 16, marginTop: 12, flexDirection: "row", gap: 8 }}
              onPress={() => setBarcodeScannerVisible(true)}
            >
              <ScanBarcodeIcon size={18} color={getColor("foreground")} />
              <Text size="14" weight="600">
                Scan Food Barcode
              </Text>
            </Button>
          </View>
        </ScrollView>

        <BarcodeScannerModal
          visible={barcodeScannerVisible}
          onClose={() => setBarcodeScannerVisible(false)}
        />
      </SafeArea>
    );
  }

  // Active meal plan view
  const dietaryLabel =
    plan.dietaryPreference === "veg"
      ? "Vegetarian"
      : plan.dietaryPreference === "vegan"
      ? "Vegan"
      : "No Preference";

  const allergiesText =
    plan.allergies && plan.allergies.length > 0 && !plan.allergies.includes("none")
      ? `${plan.allergies.map((a) => a.charAt(0).toUpperCase() + a.slice(1)).join(", ")}-Free`
      : "No Allergies";

  return (
    <SafeArea edges={["top"]} style={styles.screen}>
      <ScreenHeader>
        <ScreenHeaderBackButton
          fallbackHref={"/app/(tabs)" as Href}
          onPress={() => {
            router.replace("/app/(tabs)" as Href);
          }}
        />
        <ScreenHeaderTitle title="Daily Diet Plan" />
        <View style={{ flexDirection: "row", gap: 8 }}>
          <ScreenHeaderButton
            Icon={ScanBarcodeIcon}
            onPress={() => setBarcodeScannerVisible(true)}
          />
          <ScreenHeaderButton
            Icon={RefreshCwIcon}
            onPress={handleStartGeneration}
          />
        </View>
      </ScreenHeader>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Preference & Goal Tags */}
        <View style={styles.tagRow}>
          <View style={styles.tag}>
            <goalBadge.Icon size={14} color={getColor("foreground")} />
            <Text size="12" weight="600" color={getColor("foreground")}>
              {goalBadge.label}
            </Text>
          </View>
          <View style={styles.tag}>
            <SaladIcon size={14} color={getColor("foreground")} />
            <Text size="12" weight="600" color={getColor("foreground")}>
              {dietaryLabel}
            </Text>
          </View>
          <View style={styles.tag}>
            <ShieldCheckIcon size={14} color={getColor("foreground")} />
            <Text size="12" weight="600" color={getColor("foreground")}>
              {allergiesText}
            </Text>
          </View>
          <View style={styles.tag}>
            <CircleDollarSignIcon size={14} color={getColor("foreground")} />
            <Text size="12" weight="600" color={getColor("foreground")}>
              {plan.budgetAnalysis?.budgetTier ?? plan.monthlyBudget ?? "Budget"}
            </Text>
          </View>
        </View>

        {/* Macro Summary Card */}
        <View style={styles.summaryContainer}>
          <View style={styles.summaryTopRow}>
            <View>
              <Text size="12" color={getColor("mutedForeground")} weight="600">
                DAILY ENERGY AS PER GOAL
              </Text>
              <Text size="28" weight="700">
                {plan.totalCalories}{" "}
                <Text size="16" weight="500" color={getColor("mutedForeground")}>
                  kcal
                </Text>
              </Text>
            </View>
            {plan.budgetAnalysis?.estimatedMonthlyTotal && (
              <View style={styles.costBadge}>
                <Text size="12" weight="600" color={getColor("foreground")}>
                  {plan.budgetAnalysis.estimatedMonthlyTotal}
                </Text>
              </View>
            )}
          </View>

          <View style={styles.macrosRow}>
            <View style={styles.macroCard}>
              <Text size="12" color={getColor("mutedForeground")}>
                Protein
              </Text>
              <Text size="16" weight="700" color={getColor("protein")}>
                {Math.round(plan.totalMacros.protein)}g
              </Text>
              <Text size="10" color={getColor("mutedForeground")} weight="500">
                Target: {Math.round(targetMacros.protein)}g
              </Text>
            </View>
            <View style={styles.macroCard}>
              <Text size="12" color={getColor("mutedForeground")}>
                Carbs
              </Text>
              <Text size="16" weight="700" color={getColor("carb")}>
                {Math.round(plan.totalMacros.carbs)}g
              </Text>
              <Text size="10" color={getColor("mutedForeground")} weight="500">
                Target: {Math.round(targetMacros.carbs)}g
              </Text>
            </View>
            <View style={styles.macroCard}>
              <Text size="12" color={getColor("mutedForeground")}>
                Fats
              </Text>
              <Text size="16" weight="700" color={getColor("fat")}>
                {Math.round(plan.totalMacros.fat)}g
              </Text>
              <Text size="10" color={getColor("mutedForeground")} weight="500">
                Target: {Math.round(targetMacros.fat)}g
              </Text>
            </View>
          </View>

          {plan.notes && (
            <View style={styles.strategyBanner}>
              <Text size="12" color={getColor("mutedForeground")} style={{ lineHeight: 18 }}>
                {plan.notes}
              </Text>
            </View>
          )}
        </View>

        {/* Quick Barcode Scanner Card */}
        <Card style={styles.barcodeCard}>
          <View style={styles.barcodeCardContent}>
            <View style={styles.barcodeIconContainer}>
              <ScanBarcodeIcon size={22} color={getColor("primary")} />
            </View>
            <View style={{ flex: 1 }}>
              <Text size="14" weight="700">
                Scan Food Barcode
              </Text>
              <Text size="12" color={getColor("mutedForeground")}>
                Look up packaged foods via Open Food Facts
              </Text>
            </View>
            <Button
              variant="secondary"
              size="sm"
              style={{ borderRadius: 10, paddingHorizontal: 12 }}
              onPress={() => setBarcodeScannerVisible(true)}
            >
              <Text size="12" weight="600">
                Scan
              </Text>
            </Button>
          </View>
        </Card>

        {/* Meal List */}
        <View style={styles.mealsHeaderRow}>
          <Title size="18">Planned Meals</Title>
          <Text size="12" color={getColor("mutedForeground")}>
            Tap &ldquo;Log&rdquo; to add to daily intake
          </Text>
        </View>

        <View style={styles.mealsContainer}>
          {plan.meals.map((meal, index) => {
            const key = meal.id ?? `meal-${index}`;
            const isLogged = loggedMealIds[key] ?? false;

            return (
              <Card key={key} style={styles.mealCard}>
                <View style={styles.mealCardHeader}>
                  <View style={{ flex: 1 }}>
                    <View style={styles.slotBadge}>
                      <Text
                        size="10"
                        weight="700"
                        color={getColor("mutedForeground")}
                        style={styles.slotText}
                      >
                        {meal.mealType?.toUpperCase() ?? `MEAL ${index + 1}`}
                      </Text>
                    </View>
                    <Text size="16" weight="600" style={styles.mealTitle}>
                      {meal.name}
                    </Text>
                  </View>

                  {meal.estimatedCost && (
                    <Text size="14" weight="600" color={getColor("mutedForeground")}>
                      {meal.estimatedCost}
                    </Text>
                  )}
                </View>

                {/* Macro breakdown of this meal */}
                <View style={styles.mealMacroRow}>
                  <Text size="14" weight="600">
                    {meal.totalCalories} kcal
                  </Text>
                  <Text size="12" color={getColor("mutedForeground")}>•</Text>
                  <Text size="12" color={getColor("protein")} weight="500">
                    {Math.round(meal.totalMacros?.protein ?? 0)}g P
                  </Text>
                  <Text size="12" color={getColor("mutedForeground")}>•</Text>
                  <Text size="12" color={getColor("carb")} weight="500">
                    {Math.round(meal.totalMacros?.carbs ?? 0)}g C
                  </Text>
                  <Text size="12" color={getColor("mutedForeground")}>•</Text>
                  <Text size="12" color={getColor("fat")} weight="500">
                    {Math.round(meal.totalMacros?.fat ?? 0)}g F
                  </Text>
                </View>

                {/* Ingredients */}
                <View style={styles.foodList}>
                  {meal.foods.map((food, foodIdx) => (
                    <View key={`food-${foodIdx}`} style={styles.foodItem}>
                      <View style={styles.bulletDot} />
                      <Text size="14" style={styles.foodName}>
                        {food.name}
                      </Text>
                      <Text size="12" weight="500" color={getColor("mutedForeground")}>
                        {food.grams}g
                      </Text>
                    </View>
                  ))}
                </View>

                {/* Log button */}
                <Button
                  variant={isLogged ? "outline" : "secondary"}
                  size="md"
                  style={styles.logButton}
                  onPress={() => {
                    handleLogMeal(meal, index);
                  }}
                  disabled={isLogged}
                >
                  {isLogged ? (
                    <>
                      <CheckIcon size={16} color={getColor("foreground")} strokeWidth={2.5} />
                      <Text size="14" weight="600" color={getColor("foreground")}>
                        Logged to Today
                      </Text>
                    </>
                  ) : (
                    <>
                      <PlusIcon size={16} color={getColor("foreground")} strokeWidth={2.5} />
                      <Text size="14" weight="600">
                        Log to Today
                      </Text>
                    </>
                  )}
                </Button>
              </Card>
            );
          })}
        </View>

        {/* Budget Tips Card */}
        {plan.budgetAnalysis?.costSavingTips && (
          <View style={styles.tipsContainer}>
            <View style={styles.tipsHeader}>
              <InfoIcon size={18} color={getColor("foreground")} />
              <Title size="16">Budget & Grocery Tips</Title>
            </View>
            <View style={styles.tipsList}>
              {plan.budgetAnalysis.costSavingTips.map((tip, idx) => (
                <View key={`tip-${idx}`} style={styles.tipItem}>
                  <Text size="14" color={getColor("mutedForeground")} weight="600">
                    &bull;
                  </Text>
                  <Text
                    size="12"
                    color={getColor("mutedForeground")}
                    style={{ flex: 1, lineHeight: 18 }}
                  >
                    {tip}
                  </Text>
                </View>
              ))}
            </View>
          </View>
        )}

        {/* Regenerate Button */}
        <Button
          variant="secondary"
          size="lg"
          style={styles.regenerateButton}
          onPress={handleStartGeneration}
        >
          <RefreshCwIcon size={16} color={getColor("foreground")} />
          <Text size="14" weight="600">
            Regenerate Diet Plan
          </Text>
        </Button>
      </ScrollView>

      <BarcodeScannerModal
        visible={barcodeScannerVisible}
        onClose={() => setBarcodeScannerVisible(false)}
      />
    </SafeArea>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: getColor("background"),
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingBottom: 40,
    gap: 16,
  },
  emptyScroll: {
    flexGrow: 1,
    justifyContent: "center",
    paddingHorizontal: 20,
    paddingBottom: 40,
  },
  emptyContainer: {
    alignItems: "center",
    gap: 16,
  },
  emptyIconCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: getColor("secondary"),
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 4,
  },
  emptyTitle: {
    textAlign: "center",
  },
  emptySubtitle: {
    textAlign: "center",
    lineHeight: 22,
    maxWidth: 320,
  },
  profileSummaryCard: {
    width: "100%",
    padding: 16,
    borderRadius: 16,
    gap: 8,
  },
  statGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
  },
  statBox: {
    flex: 1,
    minWidth: "45%",
    backgroundColor: getColor("secondary"),
    padding: 12,
    borderRadius: 12,
    gap: 4,
  },
  generateButton: {
    flexDirection: "row",
    gap: 8,
    width: "100%",
    marginTop: 8,
  },
  tagRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  tag: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: getColor("secondary"),
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
  },
  summaryContainer: {
    backgroundColor: getColor("muted"),
    padding: 20,
    borderRadius: 16,
    gap: 16,
  },
  summaryTopRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
  },
  costBadge: {
    backgroundColor: getColor("secondary"),
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
  },
  macrosRow: {
    flexDirection: "row",
    gap: 10,
  },
  macroCard: {
    flex: 1,
    backgroundColor: getColor("background"),
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: getColor("secondary"),
    alignItems: "center",
    gap: 4,
  },
  strategyBanner: {
    paddingTop: 14,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: getColor("secondary"),
  },
  mealsHeaderRow: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
    marginTop: 6,
  },
  mealsContainer: {
    gap: 14,
  },
  mealCard: {
    padding: 16,
    borderRadius: 16,
    gap: 12,
  },
  mealCardHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: 12,
  },
  slotBadge: {
    marginBottom: 4,
  },
  slotText: {
    letterSpacing: 0.5,
  },
  mealTitle: {
    lineHeight: 22,
  },
  mealMacroRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  foodList: {
    backgroundColor: getColor("secondary"),
    padding: 12,
    borderRadius: 12,
    gap: 8,
  },
  foodItem: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  bulletDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: getColor("mutedForeground"),
  },
  foodName: {
    flex: 1,
  },
  logButton: {
    flexDirection: "row",
    gap: 6,
    width: "100%",
  },
  tipsContainer: {
    backgroundColor: getColor("muted"),
    padding: 20,
    borderRadius: 16,
    gap: 12,
  },
  tipsHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  tipsList: {
    gap: 8,
  },
  tipItem: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
  },
  regenerateButton: {
    flexDirection: "row",
    gap: 8,
    marginTop: 4,
  },
  generatingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    gap: 48,
    backgroundColor: getColor("background"),
    paddingHorizontal: 20,
  },
  topContainer: {
    alignItems: "center",
    width: "100%",
    gap: 16,
  },
  progressText: {
    alignItems: "center",
    fontSize: 48,
    fontFamily: resolveFontFamily({ weight: 600 }),
    color: getColor("foreground"),
    includeFontPadding: false,
  },
  generatingTitle: {
    textAlign: "center",
    fontWeight: 600,
  },
  bottomContainer: {
    width: "100%",
    gap: 12,
  },
  description: {
    textAlign: "center",
  },
  recommendationsContainer: {
    width: "100%",
    backgroundColor: getColor("muted"),
    padding: 20,
    borderRadius: 16,
    gap: 10,
    overflow: "hidden",
  },
  progressContainer: {
    position: "absolute",
    left: 0,
    right: 0,
    height: 6,
    backgroundColor: getColor("secondary"),
  },
  progressIndicator: {
    height: "100%",
    backgroundColor: getColor("primary"),
  },
  recommendationsTitle: {
    fontWeight: 600,
    paddingBottom: 8,
  },
  recommendationContainer: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  recommendationLoading: {
    width: 24,
    height: 24,
    alignItems: "center",
    justifyContent: "center",
  },
  recommendationAnimatedContainer: {
    alignItems: "center",
    justifyContent: "center",
    width: "100%",
    height: "100%",
  },
  recommendationPlaceholder: {
    width: 12,
    height: 12,
    borderRadius: 999,
    backgroundColor: getColor("muted"),
  },
  barcodeCard: {
    marginHorizontal: 16,
    marginTop: 12,
    marginBottom: 4,
    padding: 12,
    borderRadius: 16,
  },
  barcodeCardContent: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  barcodeIconContainer: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: "rgba(100, 100, 255, 0.12)",
    alignItems: "center",
    justifyContent: "center",
  },
});
