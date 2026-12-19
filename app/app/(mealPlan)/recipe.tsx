import { memo, useCallback, useMemo, useState } from "react";
import { Share, StyleSheet, View } from "react-native";
import type { LegendListRenderItemProps } from "@legendapp/list/react-native";
import { AnimatedLegendList } from "@legendapp/list/reanimated";
import Animated, {
  FadeIn,
  FadeOut,
  ReduceMotion,
} from "react-native-reanimated";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import safeGoBack from "@/lib/ui/safeGoBack";
import {
  BookmarkCheckIcon,
  BookmarkPlusIcon,
  ChefHatIcon,
  ChevronDownIcon,
  ChevronUpIcon,
  ClockIcon,
  PinIcon,
  Share2Icon,
} from "lucide-react-native";
import AppliancePicker from "@/components/mealPlan/AppliancePicker";
import { eatPlanMealWithFeedback } from "@/components/mealPlan/eatPlanMeal";
import { APPLIANCE_LABELS } from "@/components/mealPlan/planOptions";
import Button from "@/components/ui/Button";
import EmptyState from "@/components/ui/EmptyState";
import ErrorBanner from "@/components/ui/ErrorBanner";
import PressableScale from "@/components/ui/PressableScale";
import SafeArea from "@/components/ui/SafeArea";
import Skeleton from "@/components/ui/Skeleton";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import Title from "@/components/ui/Title";
import { Toast } from "@/components/ui/Toast";
import {
  useMealPlan,
  usePlanDay,
  useProfile,
  useRecipes,
} from "@/lib/db/hooks";
import {
  planMealSignature,
  savePlanMealAsRecipe,
} from "@/lib/db/repositories/recipeRepository";
import { updateProfileData } from "@/lib/db/repositories/profileRepository";
import { getAutopilotStaples, toggleAutopilotStaple } from "@/lib/food/personal";
import {
  formatCookHouseholdUnit,
  formatCookModeCard,
} from "@/lib/mealPlan/cookModeCard";
import { diningOutTips } from "@/lib/mealPlan/diningOutTips";
import { openAuthSheet } from "@/lib/auth/authModalBus";
import { useMealRecipe } from "@/lib/mealPlan/mealRecipes";
import {
  dayKey,
  dietOfDay,
  parsePlanDayRef,
  planDayAt,
  planMealKey,
  type PlanDayKind,
} from "@/lib/mealPlan/planDay";
import planMealLabel from "@/lib/mealPlan/planMealLabel";
import { haptic } from "@/lib/ui/haptics";
import { listLayout } from "@/lib/ui/motion";
import { continuousCurve, duration, gutter, minTouch, radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import type { MealRecipeRequest } from "@/shared/api";
import { type KitchenAppliance, dayRollover } from "@/shared/domain";
import type { DietPlan, DietPlanMeal } from "@/shared/plans";
import useFoodName from "@/lib/mealPlan/useFoodName";

const stepEntering = FadeIn.duration(duration.fast).reduceMotion(
  ReduceMotion.System,
);
const stepExiting = FadeOut.duration(duration.fast).reduceMotion(
  ReduceMotion.System,
);
const SKELETON_ROWS = [0, 1, 2, 3] as const;
const SKELETON_STEPS = [0, 1, 2] as const;

type RecipeRow =
  | {
      key: string;
      kind: "hero";
      slot: string;
      mealName: string;
      totalCalories: number;
      protein: number;
      carbs: number;
      fat: number;
      prepMinutes: number;
      cookMinutes: number;
    }
  | { key: string; kind: "section-header"; title: string }
  | {
      key: string;
      kind: "food-row";
      name: string;
      amount: string;
      first: boolean;
      last: boolean;
    }
  | { key: string; kind: "kitchen" }
  | {
      key: string;
      kind: "status";
      statusState: "loading" | "error";
      errorCode?: string;
    }
  | { key: string; kind: "steps-section"; steps: string[] }
  | { key: string; kind: "tips"; title?: string; tips: string[] };

const keyExtractor = (item: RecipeRow) => item.key;
const getItemType = (item: RecipeRow) => item.kind;

const RecipeHeroRow = memo(function RecipeHeroRow({
  slot,
  mealName,
  totalCalories,
  protein,
  carbs,
  fat,
  prepMinutes,
  cookMinutes,
}: {
  slot: string;
  mealName: string;
  totalCalories: number;
  protein: number;
  carbs: number;
  fat: number;
  prepMinutes: number;
  cookMinutes: number;
}) {
  const { color } = useColors();

  const stats = [
    {
      key: "kcal",
      value: Math.round(totalCalories).toLocaleString(),
      label: "kcal",
      tint: undefined,
    },
    {
      key: "p",
      value: `${Math.round(protein)}g`,
      label: "Protein",
      tint: color("protein"),
    },
    {
      key: "c",
      value: `${Math.round(carbs)}g`,
      label: "Carbs",
      tint: color("carbs"),
    },
    {
      key: "f",
      value: `${Math.round(fat)}g`,
      label: "Fat",
      tint: color("fat"),
    },
  ];

  return (
    <View style={styles.hero}>
      <View style={styles.heroTitle}>
        <View style={[styles.slotPill, continuousCurve, { backgroundColor: color("diet", 0.16) }]}>
          <Text variant="overline" tone="diet">
            {slot}
          </Text>
        </View>
        <Title variant="title1">{mealName}</Title>
        {prepMinutes + cookMinutes > 0 ? (
          <View style={styles.times}>
            <ClockIcon
              size={14}
              strokeWidth={2}
              color={color("textSecondary")}
            />
            <Text
              variant="subhead"
              tone="textSecondary"
              numeric
              style={styles.flex}
            >
              {`Prep ${prepMinutes} min · Cook ${cookMinutes} min`}
            </Text>
          </View>
        ) : null}
      </View>
      {/* What this plate gives you, at a glance: one bento card, four numbers. */}
      <Surface style={styles.stats}>
        {stats.map((s) => (
          <View key={s.key} style={styles.stat}>
            <Text variant="title2" numeric numberOfLines={1}>
              {s.value}
            </Text>
            <View style={styles.statLabel}>
              {s.tint ? (
                <View style={[styles.statDot, { backgroundColor: s.tint }]} />
              ) : null}
              <Text variant="caption" tone="textSecondary" numberOfLines={1}>
                {s.label}
              </Text>
            </View>
          </View>
        ))}
      </Surface>
    </View>
  );
});

const RecipeSectionHeaderRow = memo(function RecipeSectionHeaderRow({
  title,
}: {
  title: string;
}) {
  return (
    <Text variant="overline" tone="textSecondary" style={styles.sectionHeader}>
      {title}
    </Text>
  );
});

const RecipeFoodRow = memo(function RecipeFoodRow({
  name,
  amount,
  first,
  last,
}: {
  name: string;
  amount: string;
  first: boolean;
  last: boolean;
}) {
  const { color, scheme } = useColors();

  return (
    <View
      style={[
        { backgroundColor: color("surface"), overflow: "hidden" },
        continuousCurve,
        scheme === "dark" && {
          borderLeftWidth: StyleSheet.hairlineWidth,
          borderRightWidth: StyleSheet.hairlineWidth,
          borderColor: color("border", 0.65),
        },
        first && styles.cardTop,
        first && scheme === "dark" && { borderTopWidth: StyleSheet.hairlineWidth },
        last && styles.cardBottom,
        last && scheme === "dark" && { borderBottomWidth: StyleSheet.hairlineWidth },
      ]}
    >
      <Row first={first} name={name} amount={amount} />
    </View>
  );
});

const RecipeKitchenRow = memo(function RecipeKitchenRow({
  appliances,
  onSave,
}: {
  appliances?: KitchenAppliance[];
  onSave: (next: KitchenAppliance[]) => void;
}) {
  const [editingKitchen, setEditingKitchen] = useState(false);
  const [draftKitchen, setDraftKitchen] = useState<KitchenAppliance[]>([]);

  const applianceSummary = useMemo(
    () =>
      appliances?.length
        ? appliances.map((a) => APPLIANCE_LABELS[a]).join(", ")
        : "A usual home kitchen: gas stove, pressure cooker, mixer",
    [appliances],
  );

  return (
    <Animated.View layout={listLayout} style={styles.sectionTop}>
      <Section title="Your kitchen">
        {editingKitchen ? (
          <Animated.View
            entering={stepEntering}
            exiting={stepExiting}
            layout={listLayout}
          >
            <Surface style={styles.kitchenEdit}>
              <AppliancePicker
                value={draftKitchen}
                onChange={setDraftKitchen}
              />
              <View style={styles.kitchenButtons}>
                <Button
                  variant="ghost"
                  size="sm"
                  onPress={() => {
                    setEditingKitchen(false);
                  }}
                >
                  Cancel
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onPress={() => {
                    onSave(draftKitchen);
                    setEditingKitchen(false);
                  }}
                  style={styles.noShrink}
                >
                  Update recipe
                </Button>
              </View>
            </Surface>
          </Animated.View>
        ) : (
          <Animated.View
            entering={stepEntering}
            exiting={stepExiting}
            layout={listLayout}
          >
            <Surface style={styles.kitchenRow}>
              <Text variant="subhead" tone="textSecondary" style={styles.flex}>
                {applianceSummary}
              </Text>
              <Button
                variant="ghost"
                size="sm"
                style={styles.noShrink}
                onPress={() => {
                  setDraftKitchen(appliances ?? []);
                  setEditingKitchen(true);
                }}
              >
                Change
              </Button>
            </Surface>
          </Animated.View>
        )}
      </Section>
    </Animated.View>
  );
});

const RecipeStatusRow = memo(function RecipeStatusRow({
  statusState,
  errorCode,
  onRetry,
}: {
  statusState: "loading" | "error";
  errorCode?: string;
  onRetry: () => void;
}) {
  const { color } = useColors();

  if (statusState === "loading") {
    return (
      <View style={[styles.skeletonWrap, styles.sectionTop]}>
        <Text variant="caption" tone="textSecondary">
          Writing the recipe for your portion…
        </Text>
        <Skeleton style={{ height: 12, width: 100 }} />
        <Surface padding="none" style={styles.skeletonCard}>
          {SKELETON_ROWS.map((idx) => (
            <View
              key={idx}
              style={[
                styles.row,
                idx > 0 && {
                  borderTopWidth: StyleSheet.hairlineWidth,
                  borderColor: color("border"),
                },
              ]}
            >
              <Skeleton
                style={{ height: 16, width: idx % 2 === 0 ? "58%" : "46%" }}
              />
              <View style={styles.flex} />
              <Skeleton style={{ height: 14, width: 52 }} />
            </View>
          ))}
        </Surface>
        <Skeleton style={{ height: 12, width: 76, marginTop: space.sm }} />
        {SKELETON_STEPS.map((idx) => (
          <View key={idx} style={styles.step}>
            <Skeleton style={styles.stepNumber} />
            <View style={[styles.flex, { gap: space.xs }]}>
              <Skeleton style={{ height: 15, width: "92%" }} />
              <Skeleton style={{ height: 15, width: "68%" }} />
            </View>
          </View>
        ))}
      </View>
    );
  }

  if (errorCode === "unauthorized") {
    return (
      <ErrorBanner
        message="Sign in to load AI cooking recipes."
        actionLabel="Sign in"
        onAction={() => {
          openAuthSheet({
            reason: "Sign in to load AI cooking recipes.",
            onSignedIn: onRetry,
          });
        }}
        style={styles.sectionTop}
      />
    );
  }

  const message =
    errorCode === "ai_unavailable" ||
        errorCode === "rate_limited" ||
        errorCode === "upstream_failed"
      ? "Recipe generator is busy or unavailable right now. Try again shortly."
      : "Couldn't get the recipe right now. Check your connection.";

  return (
    <ErrorBanner
      message={message}
      actionLabel="Try again"
      onAction={onRetry}
      style={styles.sectionTop}
    />
  );
});

const RecipeStepsRow = memo(function RecipeStepsRow({
  steps,
}: {
  steps: string[];
}) {
  const { color } = useColors();
  const [stepsExpanded, setStepsExpanded] = useState(true);

  return (
    <Animated.View layout={listLayout}>
      <PressableScale
        feedback="selection"
        scaleTo={0.985}
        hitSlop={8}
        accessibilityRole="button"
        accessibilityState={{ expanded: stepsExpanded }}
        accessibilityLabel={
          stepsExpanded ? "Hide steps" : "Show steps"
        }
        onPress={() => {
          setStepsExpanded((v) => !v);
        }}
        style={styles.stepsToggle}
      >
        <Text
          variant="headline"
          numeric
          style={styles.flex}
          numberOfLines={1}
          ellipsizeMode="tail"
        >
          Steps
          <Text
            variant="headline"
            tone="textTertiary"
            numeric
          >{`  ${steps.length}`}</Text>
        </Text>
        {stepsExpanded ? (
          <ChevronUpIcon size={16} color={color("textSecondary")} />
        ) : (
          <ChevronDownIcon size={16} color={color("textSecondary")} />
        )}
      </PressableScale>

      {stepsExpanded ? (
        <Animated.View
          entering={stepEntering}
          exiting={stepExiting}
          layout={listLayout}
          style={styles.steps}
        >
          {steps.map((step, idx) => (
            <View key={`step-${idx}`} style={styles.step}>
              <View
                style={[styles.stepNumber, { backgroundColor: color("diet", 0.16) }]}
              >
                <Text variant="subhead" weight="700" tone="diet" numeric>
                  {idx + 1}
                </Text>
              </View>
              <Text variant="body" style={styles.flex}>
                {step}
              </Text>
            </View>
          ))}
        </Animated.View>
      ) : null}
    </Animated.View>
  );
});

const RecipeTipsRow = memo(function RecipeTipsRow({
  title = "Tips",
  tips,
}: {
  title?: string;
  tips: string[];
}) {
  return (
    <View style={styles.sectionTop}>
      <Section title={title}>
        <Surface style={styles.tips}>
          {tips.map((tip, i) => (
            <Text key={i} variant="subhead" tone="textSecondary">
              • {tip}
            </Text>
          ))}
        </Surface>
      </Section>
    </View>
  );
});

/**
 * How to cook one of today's planned meals: the planned portion, then
 * ingredients, steps and tips written for the user's kitchen, diet and
 * language. Opened from a meal in the plan with `day` (a weekday or "fasting") and `index`.
 */
export default function PlanMealRecipeScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ day?: string; index?: string }>();
  const plan = useMealPlan();
  const profile = useProfile();
  const index = Number(params.index ?? 0);
  const day = plan ? planDayAt(plan, parsePlanDayRef(params.day)) : undefined;
  const kind: PlanDayKind = day?.kind ?? "main";
  const meals = day?.meals ?? [];
  const meal = meals.at(index);
  const isDiningOut =
    profile.data?.travel?.active === true &&
    profile.data.travel.foodSetup === "dining_out";

  return (
    <SafeArea edges={["bottom"]} style={styles.screen}>
      <Stack.Screen
        options={{
          ...(isDiningOut ? { title: "Hotel & dining out" } : {}),
          headerRight:
            meal && !isDiningOut
              ? () => (
                  <View style={styles.headerActions}>
                    <StapleButton name={meal.name} />
                    <SaveRecipeButton meal={meal} />
                  </View>
                )
              : undefined,
        }}
      />
      {plan && meal ? (
        isDiningOut ? (
          <DiningOutGuide plan={plan} meal={meal} kind={kind} index={index} />
        ) : (
          <Recipe plan={plan} meal={meal} kind={kind} index={index} />
        )
      ) : (
        <View style={styles.empty}>
          <EmptyState
            icon={ChefHatIcon}
            title={plan ? "Meal not found" : "No meal plan yet"}
            message={plan ? "This meal isn't in your plan any more. Go back to see today's meals." : "Get daily meals built around your calorie target, diet, allergies and grocery budget."}
            actionLabel={plan ? "Back to meal plan" : "Generate meal plan"}
            onAction={() => {
              if (plan) {
                safeGoBack(router, "/app/(tabs)/diet");
              } else {
                router.replace("/app/(mealPlan)/generate");
              }
            }}
          />
        </View>
      )}
    </SafeArea>
  );
}

/** Pins the dish as an Autopilot Staple: new plans keep it, past the usual cooldown. */
function StapleButton({ name }: { name: string }) {
  const { color } = useColors();
  const key = name.toLowerCase().trim();
  const [pinned, setPinned] = useState(() => getAutopilotStaples().includes(key));

  const toggle = useCallback(() => {
    const next = toggleAutopilotStaple(name).includes(key);
    setPinned(next);
    haptic.selection();
    Toast.show({
      text: next ? "Autopilot Staple pinned" : "Autopilot Staple unpinned",
      variant: "success",
    });
  }, [key, name]);

  return (
    <PressableScale
      feedback="light"
      accessibilityRole="button"
      accessibilityState={{ selected: pinned }}
      accessibilityLabel={pinned ? "Autopilot Staple pinned" : "Pin as Autopilot Staple"}
      onPress={toggle}
      style={[
        styles.headerBtn,
        { backgroundColor: color("surface"), borderColor: color("border", 0.65) },
      ]}
    >
      {pinned ? (
        <PinIcon size={20} strokeWidth={1.75} color={color("diet")} fill={color("diet")} />
      ) : (
        <PinIcon size={20} strokeWidth={1.75} color={color("text")} />
      )}
    </PressableScale>
  );
}

/** Saves the planned meal to My recipes, to log again or swap into another day. */
function SaveRecipeButton({ meal }: { meal: DietPlanMeal }) {
  const { color } = useColors();
  const signature = useMemo(() => planMealSignature(meal), [meal]);
  const recipes = useRecipes();
  const isSaved = useMemo(
    () => recipes.some((r) => r.sourcePlanMeal === signature),
    [recipes, signature],
  );

  const save = useCallback(() => {
    if (isSaved) {
      Toast.show({ text: "Already in your recipes", variant: "success" });
      return;
    }
    const recipe = savePlanMealAsRecipe(meal);
    if (!recipe) {
      Toast.show({ text: "This meal has no foods to save yet.", variant: "error" });
      return;
    }
    haptic.success();
    Toast.show({
      text: `Saved "${recipe.name}" to your recipes`,
      variant: "success",
    });
  }, [isSaved, meal]);

  return (
    <PressableScale
      feedback="light"
      accessibilityRole="button"
      accessibilityLabel={
        isSaved ? "Already in your recipes" : "Save as recipe"
      }
      onPress={save}
      style={[
        styles.headerBtn,
        { backgroundColor: color("surface"), borderColor: color("border", 0.65) },
      ]}
    >
      {isSaved ? (
        <BookmarkCheckIcon size={20} strokeWidth={1.75} color={color("diet")} />
      ) : (
        <BookmarkPlusIcon size={20} strokeWidth={1.75} color={color("text")} />
      )}
    </PressableScale>
  );
}

function DiningOutGuide({
  plan,
  meal,
  kind,
  index,
}: {
  plan: DietPlan;
  meal: DietPlanMeal;
  kind: PlanDayKind;
  index: number;
}) {
  const profile = useProfile();
  const foodName = useFoodName();
  const diet = dietOfDay(plan, kind);
  const key = planMealKey(meal, index);
  const rollover = dayRollover(profile.data);
  const today = useMemo(() => dayKey(new Date()), []);
  const status = usePlanDay(today)[key]?.status;
  const slot = useMemo(
    () => planMealLabel(meal, index, rollover),
    [meal, index, rollover],
  );
  const macros = meal.totalMacros;
  const guidance = useMemo(() => diningOutTips({ meal, diet }), [meal, diet]);

  const eat = useCallback(() => {
    eatPlanMealWithFeedback(key, meal);
  }, [key, meal]);

  const rows = useMemo<RecipeRow[]>(() => {
    const out: RecipeRow[] = [
      {
        key: "hero",
        kind: "hero",
        slot,
        mealName: meal.name,
        totalCalories: meal.totalCalories,
        protein: macros?.protein ?? 0,
        carbs: macros?.carbs ?? 0,
        fat: macros?.fat ?? 0,
        prepMinutes: 0,
        cookMinutes: 0,
      },
      {
        key: "order-header",
        kind: "section-header",
        title: "What to order",
      },
    ];
    meal.foods.forEach((food, i) => {
      out.push({
        key: `order-${food.name}-${i}`,
        kind: "food-row",
        name: foodName(food.name),
        amount: formatCookHouseholdUnit(food.name, food.grams),
        first: i === 0,
        last: i === meal.foods.length - 1,
      });
    });
    out.push({
      key: "protein-tips",
      kind: "tips",
      title: "How to boost protein",
      tips: guidance.proteinTips,
    });
    out.push({
      key: "ordering-tips",
      kind: "tips",
      title: "Hotel & restaurant tips",
      tips: guidance.orderingTips,
    });
    return out;
  }, [
    foodName,
    guidance.orderingTips,
    guidance.proteinTips,
    macros?.carbs,
    macros?.fat,
    macros?.protein,
    meal.foods,
    meal.name,
    meal.totalCalories,
    slot,
  ]);

  const renderItem = useCallback(
    ({ item }: LegendListRenderItemProps<RecipeRow>) => {
      if (item.kind === "hero") {
        return (
          <RecipeHeroRow
            slot={item.slot}
            mealName={item.mealName}
            totalCalories={item.totalCalories}
            protein={item.protein}
            carbs={item.carbs}
            fat={item.fat}
            prepMinutes={0}
            cookMinutes={0}
          />
        );
      }
      if (item.kind === "section-header") {
        return <RecipeSectionHeaderRow title={item.title} />;
      }
      if (item.kind === "food-row") {
        return (
          <RecipeFoodRow
            name={item.name}
            amount={item.amount}
            first={item.first}
            last={item.last}
          />
        );
      }
      if (item.kind === "tips") {
        return <RecipeTipsRow title={item.title} tips={item.tips} />;
      }
      return null;
    },
    [],
  );

  return (
    <>
      <AnimatedLegendList
        contentInsetAdjustmentBehavior="automatic"
        data={rows}
        keyExtractor={keyExtractor}
        getItemType={getItemType}
        itemLayoutAnimation={listLayout}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        renderItem={renderItem}
      />
      <View style={styles.footer}>
        <Button
          onPress={eat}
          disabled={status !== undefined}
          style={styles.flex}
        >
          {status === "eaten"
            ? "Eaten"
            : status === "skipped"
              ? "Skipped"
              : "Ate it"}
        </Button>
      </View>
    </>
  );
}

function Recipe({
  plan,
  meal,
  kind,
  index,
}: {
  plan: DietPlan;
  meal: DietPlanMeal;
  kind: PlanDayKind;
  index: number;
}) {
  const { color } = useColors();
  const profile = useProfile();
  const foodName = useFoodName();
  const appliances = profile.data?.kitchenAppliances;

  const diet = dietOfDay(plan, kind);
  const request = useMemo<MealRecipeRequest>(
    () => ({
      meal: {
        name: meal.name,
        mealType: meal.mealType,
        foods: meal.foods.map((f) => ({ name: f.name, grams: f.grams })),
      },
      dietaryPreference: diet,
      allergies: (plan.allergies ?? []).filter((a) => a !== "none"),
      ...(appliances?.length ? { appliances } : {}),
    }),
    [meal, diet, plan.allergies, appliances],
  );
  const { load, retry } = useMealRecipe(request);

  const key = planMealKey(meal, index);
  const rollover = dayRollover(profile.data);
  const today = useMemo(() => dayKey(new Date()), []);
  const status = usePlanDay(today)[key]?.status;
  const slot = useMemo(
    () => planMealLabel(meal, index, rollover),
    [meal, index, rollover],
  );
  const macros = meal.totalMacros;

  const shareCookCard = useCallback(() => {
    const message = formatCookModeCard({
      meal,
      slotLabel: slot,
      recipe: load.state === "done" ? load.recipe : undefined,
      formatFood: foodName,
    });
    haptic.selection();
    void Share.share({ message, title: "Cook card" });
  }, [foodName, load, meal, slot]);

  const saveKitchen = useCallback(
    (next: KitchenAppliance[]) => {
      if (profile.data)
        updateProfileData({ ...profile.data, kitchenAppliances: next });
    },
    [profile.data],
  );

  const eat = useCallback(() => {
    eatPlanMealWithFeedback(key, meal);
  }, [key, meal]);

  const recipeRows = useMemo<RecipeRow[]>(() => {
    const rows: RecipeRow[] = [
      {
        key: "hero",
        kind: "hero",
        slot,
        mealName: meal.name,
        totalCalories: meal.totalCalories,
        protein: macros?.protein ?? 0,
        carbs: macros?.carbs ?? 0,
        fat: macros?.fat ?? 0,
        prepMinutes: load.state === "done" ? load.recipe.prepMinutes : 0,
        cookMinutes: load.state === "done" ? load.recipe.cookMinutes : 0,
      },
      {
        key: "portion-header",
        kind: "section-header",
        title: "Your portion",
      },
    ];
    meal.foods.forEach((food, i) => {
      rows.push({
        key: `portion-${food.name}-${i}`,
        kind: "food-row",
        name: foodName(food.name),
        amount: formatCookHouseholdUnit(food.name, food.grams),
        first: i === 0,
        last: i === meal.foods.length - 1,
      });
    });
    rows.push({ key: "kitchen", kind: "kitchen" });

    if (load.state === "loading" || load.state === "error") {
      rows.push({
        key: "status",
        kind: "status",
        statusState: load.state,
        errorCode: load.state === "error" ? load.code : undefined,
      });
    } else {
      if (load.recipe.ingredients.length > 0) {
        rows.push({
          key: "ingredients-header",
          kind: "section-header",
          title: "Ingredients",
        });
        load.recipe.ingredients.forEach((item, i) => {
          rows.push({
            key: `ing-${item.name}-${i}`,
            kind: "food-row",
            name: item.name,
            amount: item.amount,
            first: i === 0,
            last: i === load.recipe.ingredients.length - 1,
          });
        });
      }
      if (load.recipe.steps.length > 0) {
        rows.push({
          key: "steps-section",
          kind: "steps-section",
          steps: load.recipe.steps,
        });
      }
      if (load.recipe.tips.length > 0) {
        rows.push({ key: "tips", kind: "tips", tips: load.recipe.tips });
      }
    }
    return rows;
  }, [
    foodName,
    load,
    macros?.carbs,
    macros?.fat,
    macros?.protein,
    meal.foods,
    meal.name,
    meal.totalCalories,
    slot,
  ]);

  const renderItem = useCallback(
    ({ item }: LegendListRenderItemProps<RecipeRow>) => {
      if (item.kind === "hero") {
        return (
          <RecipeHeroRow
            slot={item.slot}
            mealName={item.mealName}
            totalCalories={item.totalCalories}
            protein={item.protein}
            carbs={item.carbs}
            fat={item.fat}
            prepMinutes={item.prepMinutes}
            cookMinutes={item.cookMinutes}
          />
        );
      }
      if (item.kind === "section-header") {
        return <RecipeSectionHeaderRow title={item.title} />;
      }
      if (item.kind === "food-row") {
        return (
          <RecipeFoodRow
            name={item.name}
            amount={item.amount}
            first={item.first}
            last={item.last}
          />
        );
      }
      if (item.kind === "kitchen") {
        return (
          <RecipeKitchenRow appliances={appliances} onSave={saveKitchen} />
        );
      }
      if (item.kind === "status") {
        return (
          <RecipeStatusRow
            statusState={item.statusState}
            errorCode={item.errorCode}
            onRetry={retry}
          />
        );
      }
      if (item.kind === "steps-section") {
        return <RecipeStepsRow steps={item.steps} />;
      }
      return <RecipeTipsRow title={item.title} tips={item.tips} />;
    },
    [appliances, retry, saveKitchen],
  );

  return (
    <>
      <AnimatedLegendList
        contentInsetAdjustmentBehavior="automatic"
        data={recipeRows}
        keyExtractor={keyExtractor}
        getItemType={getItemType}
        itemLayoutAnimation={listLayout}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        renderItem={renderItem}
      />

      {/* One primary action. Sharing the cook card is a round secondary beside it. */}
      <View style={styles.footer}>
        <PressableScale
          feedback="light"
          accessibilityRole="button"
          accessibilityLabel="Share WhatsApp cook card"
          onPress={shareCookCard}
          style={[styles.shareBtn, { backgroundColor: color("fill") }]}
        >
          <Share2Icon size={20} color={color("text")} />
        </PressableScale>
        <Button
          onPress={eat}
          disabled={status !== undefined}
          style={styles.flex}
        >
          {status === "eaten"
            ? "Eaten"
            : status === "skipped"
              ? "Skipped"
              : "Ate it"}
        </Button>
      </View>
    </>
  );
}

const Section = memo(function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <View style={styles.section}>
      <Text variant="overline" tone="textSecondary">
        {title}
      </Text>
      {children}
    </View>
  );
});

const Row = memo(function Row({
  name,
  amount,
  first,
}: {
  name: string;
  amount: string;
  first: boolean;
}) {
  const { color } = useColors();
  return (
    <View
      style={[
        styles.row,
        !first && {
          borderTopWidth: StyleSheet.hairlineWidth,
          borderColor: color("border"),
        },
      ]}
    >
      <Text
        variant="body"
        style={styles.flex}
        numberOfLines={2}
        ellipsizeMode="tail"
      >
        {name}
      </Text>
      {amount ? (
        <Text
          variant="subhead"
          tone="textSecondary"
          numeric
          numberOfLines={2}
          ellipsizeMode="tail"
          style={styles.amountText}
        >
          {amount}
        </Text>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    paddingHorizontal: 0,
  },
  headerBtn: {
    width: minTouch,
    height: minTouch,
    borderRadius: radius.full,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: "center",
    justifyContent: "center",
  },
  empty: {
    flex: 1,
    justifyContent: "center",
    paddingHorizontal: gutter,
  },
  content: {
    paddingHorizontal: gutter,
    paddingBottom: space["3xl"],
  },
  sectionTop: {
    marginTop: space["2xl"],
  },
  sectionHeader: {
    marginTop: space["2xl"],
    marginBottom: space.sm,
  },
  stepsToggle: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: space["2xl"],
    marginBottom: space.sm,
    paddingVertical: space.xs,
  },
  cardTop: {
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
  },
  cardBottom: {
    borderBottomLeftRadius: radius.lg,
    borderBottomRightRadius: radius.lg,
  },
  hero: {
    gap: space.lg,
    paddingTop: space.sm,
  },
  heroTitle: {
    gap: space.xs,
  },
  slotPill: {
    alignSelf: "flex-start",
    paddingHorizontal: space.sm,
    paddingVertical: 3,
    borderRadius: radius.sm,
    marginBottom: 2,
  },
  stats: {
    flexDirection: "row",
    paddingHorizontal: space.md,
  },
  stat: {
    flex: 1,
    minWidth: 0,
    alignItems: "center",
    gap: 2,
  },
  statLabel: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
  },
  statDot: {
    width: 6,
    height: 6,
    borderRadius: radius.full,
  },
  times: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: space.xs,
    marginTop: space.xs,
  },
  section: {
    gap: space.sm,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
  },
  amountText: {
    flexShrink: 0,
    maxWidth: "40%",
    textAlign: "right",
  },
  kitchenRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
  },
  kitchenEdit: {
    gap: space.md,
  },
  headerActions: {
    flexDirection: "row",
    gap: space.sm,
  },
  kitchenButtons: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "flex-end",
    gap: space.sm,
  },
  skeletonWrap: {
    gap: space.md,
  },
  skeletonCard: {
    overflow: "hidden",
  },
  steps: {
    gap: space.lg,
  },
  step: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: space.md,
  },
  stepNumber: {
    width: 28,
    height: 28,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  bold: {
    fontWeight: "700",
  },
  tips: {
    gap: space.sm,
  },
  flex: {
    flex: 1,
    minWidth: 0,
  },
  noShrink: {
    flexShrink: 0,
  },
  footer: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    paddingHorizontal: gutter,
    paddingTop: space.sm,
    paddingBottom: space.lg,
  },
  shareBtn: {
    width: 52,
    height: 52,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
  },
});
