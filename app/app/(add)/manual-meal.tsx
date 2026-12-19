import { useLocalSearchParams, useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { KeyboardAvoidingView } from "react-native-keyboard-controller";

import Button from "@/components/ui/Button";
import Chip from "@/components/ui/Chip";
import SegmentedControl from "@/components/ui/SegmentedControl";
import { useSafeArea } from "@/components/ui/SafeArea";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import TextInput from "@/components/ui/TextInput";
import { Toast } from "@/components/ui/Toast";
import {
  ScreenFooter,
  ScreenFooterButton,
} from "@/components/ui/screen/ScreenFooter";
import {
  ScreenMain,
  ScreenMainScrollView,
} from "@/components/ui/screen/ScreenMain";
import RecipeList from "@/components/meal/RecipeList";
import QuickLogList from "@/components/meal/QuickLogList";
import VoiceInputButton from "@/components/meal/VoiceInputButton";
import VoicePermissionBanner from "@/components/ui/VoicePermissionBanner";
import { copyMeal, logFood } from "@/lib/db/repositories/foodShortcutsRepository";
import RequestFoodModal from "@/components/meal/RequestFoodModal";
import { logRecipe, type Recipe } from "@/lib/db/repositories/recipeRepository";
import { useFavouriteFoods, useFrequentFoods, useProfile, useRecipes, useYesterdayMeals } from "@/lib/db/hooks";
import { logManualMeal } from "@/lib/meal/logManualMeal";
import { logDescriptionMeal } from "@/lib/meal/logDescriptionMeal";
import { useVoiceInput } from "@/lib/meal/useVoiceInput";
import { MEAL_TYPE_OPTIONS, mealTypeForTime, mealTypeLabel } from "@/lib/meal/mealTypes";
import { type MealItemInput, type MealType, dayRollover } from "@/shared/domain";
import { parseLocaleFloat } from "@/shared/math";
import logError from "@/lib/utils/logError";
import { isOfflineError } from "@/lib/api/errors";
import { handleAuthRequiredError } from "@/lib/auth/authModalBus";
import { getPaywallGateReason } from "@/lib/pricing/entitlementStore";
import { gutter, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";

/**
 * Three ways in: a past meal or saved food, a description, or the numbers.
 * ("Quick add", calories alone, is the numbers mode with only calories filled.)
 */
type EntryMode = "saved" | "describe" | "nutrition";

const ENTRY_MODES: { mode: EntryMode; label: string }[] = [
  { mode: "saved", label: "Saved" },
  { mode: "describe", label: "Describe" },
  { mode: "nutrition", label: "Macros" },
];

function entryModeOf(value: unknown): EntryMode | undefined {
  return ENTRY_MODES.find((m) => m.mode === value)?.mode;
}

/** Parses a numeric text field, treating blanks and non-positive values as 0. */
function parsePositiveNumber(value: string): number {
  const n = parseLocaleFloat(value);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

export default function ManualMealScreen() {
  const { color } = useColors();
  const router = useRouter();
  const insets = useSafeArea();

  const params = useLocalSearchParams<{ mode?: string }>();
  const hasRecipes = useRecipes().length > 0;
  const hasFavourites = useFavouriteFoods().length > 0;
  const frequentFoods = useFrequentFoods(30);
  const hasFrequent = frequentFoods.length > 0;
  const frequentFoodNames = useMemo(
    () => frequentFoods.map((food) => food.item.name),
    [frequentFoods],
  );
  const hasYesterday = useYesterdayMeals().length > 0;
  const hasShortcuts = hasRecipes || hasFavourites || hasFrequent || hasYesterday;
  // One-tap shortcuts first once there are some; a deep link may pick the tab.
  const [entryMode, setEntryMode] = useState<EntryMode>(
    entryModeOf(params.mode) ?? (hasShortcuts ? "saved" : "describe"),
  );
  const [isRequestingFood, setIsRequestingFood] = useState(false);
  const rollover = dayRollover(useProfile().data);
  // Always set, guessed from the clock (adjusted for shift rollover),
  // so the meal counts against the plan's meal for that slot; one tap changes it.
  const [mealType, setMealType] = useState<MealType>(() => mealTypeForTime(new Date(), rollover));
  const [isSaving, setIsSaving] = useState(false);

  // Describe mode fields
  const [description, setDescription] = useState("");
  const [calorieOverride, setCalorieOverride] = useState("");
  const voice = useVoiceInput(setDescription, { frequentFoodNames });

  // Nutrition mode fields
  const [name, setName] = useState("");
  const [calories, setCalories] = useState("");
  const [protein, setProtein] = useState("");
  const [carbs, setCarbs] = useState("");
  const [fat, setFat] = useState("");
  const [fiber, setFiber] = useState("");
  const [sugar, setSugar] = useState("");
  const [sodium, setSodium] = useState("");

  const canSave = useMemo(() => {
    if (entryMode === "saved") return false;
    if (entryMode === "describe") {
      return description.trim().length > 0;
    }
    // The numbers: any of them will do; the name is optional.
    return (
      parsePositiveNumber(calories) > 0 ||
      parsePositiveNumber(protein) > 0 ||
      parsePositiveNumber(carbs) > 0 ||
      parsePositiveNumber(fat) > 0
    );
  }, [entryMode, description, calories, protein, carbs, fat]);

  const handleLogRecipe = (recipe: Recipe) => {
    if (isSaving) return;
    try {
      const mealId = logRecipe(recipe.id, mealType);
      router.replace({ pathname: "/app/(meal)/meal", params: { mealId } });
    } catch (error) {
      logError("Recipe log error", error);
      Toast.show({ text: "Something went wrong. Please try again.", variant: "error" });
    }
  };

  const openMeal = (mealId: string) => {
    router.replace({ pathname: "/app/(meal)/meal", params: { mealId } });
  };

  const handleCopyMeal = (sourceId: string) => {
    if (isSaving) return;
    try {
      openMeal(copyMeal(sourceId, mealType));
    } catch (error) {
      logError("Copy meal error", error);
      Toast.show({ text: "Something went wrong. Please try again.", variant: "error" });
    }
  };

  const handleLogFood = (item: MealItemInput) => {
    if (isSaving) return;
    try {
      openMeal(logFood(item, mealType));
    } catch (error) {
      logError("Log food error", error);
      Toast.show({ text: "Something went wrong. Please try again.", variant: "error" });
    }
  };

  const handleSave = async () => {
    if (!canSave || isSaving) return;
    voice.stop();
    setIsSaving(true);

    try {
      let mealId: string;

      if (entryMode === "describe") {
        mealId = await logDescriptionMeal({
          mealType,
          description: description.trim(),
          calorieOverride: parsePositiveNumber(calorieOverride) || undefined,
        });
      } else {
        const named = name.trim().length > 0;
        mealId = logManualMeal({
          mealType,
          name: named ? name.trim() : "Quick add",
          calories: parsePositiveNumber(calories),
          protein: parsePositiveNumber(protein),
          carbs: parsePositiveNumber(carbs),
          fat: parsePositiveNumber(fat),
          fiber: parsePositiveNumber(fiber),
          sugar: parsePositiveNumber(sugar),
          sodium: parsePositiveNumber(sodium),
        });
      }

      router.replace({ pathname: "/app/(meal)/meal", params: { mealId } });
    } catch (error) {
      logError("Manual meal save error", error);
      if (entryMode === "describe" && handleAuthRequiredError(error, "Sign in to log meals with AI descriptions.")) {
        return;
      }
      if (entryMode === "describe" && getPaywallGateReason(error)) {
        Toast.show({
          text: error instanceof Error ? error.message : "Free AI limit reached.",
          variant: "error",
        });
        router.push({ pathname: "/app/(settings)/pro", params: { reason: "quota" } });
        return;
      }
      // Offline, "be more specific" sent people rewording a description the
      // server never saw: say it needs a connection, and what works without one.
      const unreachable = isOfflineError(error);
      Toast.show({
        text: unreachable
          ? "You're offline. Describing food needs a connection: enter the calories instead, or log from Quick log."
          : entryMode === "describe"
            ? "Could not identify foods. Try being more specific."
            : "Something went wrong. Please try again.",
        variant: "error",
      });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <ScreenMain edges={[]}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior="padding"
        keyboardVerticalOffset={-insets.bottom + 16}
      >
        <ScreenMainScrollView safeAreaProps={{ edges: ["left", "right"] }}>
          {/* How to log: one line, the task right under it. */}
          <SegmentedControl
            options={ENTRY_MODES.map(({ label }) => label)}
            selectedOption={ENTRY_MODES.find((m) => m.mode === entryMode)?.label ?? "Describe"}
            onChange={(label) => {
              const mode = ENTRY_MODES.find((m) => m.label === label)?.mode;
              if (!mode) return;
              if (mode !== "describe") voice.stop();
              setEntryMode(mode);
            }}
          />

          {/* Meal type: preset from the time of day, so usually untouched. */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chipRow}
            style={styles.chipScroll}
          >
            {MEAL_TYPE_OPTIONS.map((option) => (
              <Chip
                key={option.value}
                label={mealTypeLabel(option.value, rollover)}
                selected={mealType === option.value}
                selectedTone="diet"
                accessibilityRole="button"
                style={styles.chip}
                onPress={() => {
                  setMealType(option.value);
                }}
              />
            ))}
          </ScrollView>

          {entryMode === "saved" ? (
            <View style={styles.sectionStack}>
              <QuickLogList onCopyMeal={handleCopyMeal} onLogFood={handleLogFood} disabled={isSaving} />
              <Text variant="overline" tone="textSecondary" style={styles.overlineLabel}>
                My recipes
              </Text>
              <RecipeList onLog={handleLogRecipe} disabled={isSaving} />
              <Text variant="caption" color={color("textSecondary")} style={styles.hint}>
                To save a meal, open it and choose Save as recipe from the ⋮ menu.
              </Text>
            </View>
          ) : entryMode === "describe" ? (
            <View style={styles.sectionStack}>
              <Surface style={styles.card}>
                <TextInput
                  label="What did you eat?"
                  placeholder="e.g. 2 roti, 1 katori dal, a bowl of rice, 1 glass chaas"
                  value={description}
                  onChangeText={setDescription}
                  multiline
                  autoFocus
                  style={styles.multilineInput}
                />
                <VoiceInputButton
                  isListening={voice.isListening}
                  onPress={() => void voice.toggle(description)}
                  disabled={isSaving}
                />
                <VoicePermissionBanner
                  visible={voice.permissionDenied}
                  message="Microphone access is needed to log workouts and meals by voice."
                  actionLabel="Open settings"
                  onOpenSettings={voice.openAppSettings}
                />
                <Text variant="caption" color={color("textSecondary")}>
                  Describe ingredients with amounts. Nutrition is looked up automatically from our food database.
                </Text>
                <Button
                  variant="text"
                  size="sm"
                  style={styles.requestLink}
                  onPress={() => { setIsRequestingFood(true); }}
                >
                  <Text variant="caption" color={color("accent")}>
                    Can’t find a food? Request it
                  </Text>
                </Button>
              </Surface>

              <Surface style={styles.card}>
                <Text variant="overline" tone="textSecondary">
                  Calorie override (optional)
                </Text>
                <TextInput
                  label="Calories"
                  placeholder="Auto"
                  suffix="kcal"
                  keyboardType="numeric"
                  value={calorieOverride}
                  onChangeText={setCalorieOverride}
                />
                <Text variant="caption" color={color("textSecondary")}>
                  Leave blank to use database values. Set a value to scale portions to match.
                </Text>
              </Surface>
            </View>
          ) : (
            <View style={styles.sectionStack}>
              <Surface style={styles.card}>
                <NumberField label="Calories" suffix="kcal" value={calories} onChangeText={setCalories} fill={false} />
                <View style={styles.row}>
                  <NumberField label="Protein" suffix="g" value={protein} onChangeText={setProtein} />
                  <NumberField label="Carbs" suffix="g" value={carbs} onChangeText={setCarbs} />
                  <NumberField label="Fat" suffix="g" value={fat} onChangeText={setFat} />
                </View>

                <TextInput
                  label="Name (optional)"
                  placeholder="e.g. Office canteen thali"
                  value={name}
                  onChangeText={setName}
                />
                <Text variant="caption" color={color("textSecondary")}>
                  Know just the calories? That’s enough; macros are optional.
                </Text>
              </Surface>

              <Surface style={styles.card}>
                <Text variant="overline" tone="textSecondary">
                  More (optional)
                </Text>
                <View style={styles.row}>
                  <NumberField label="Fiber" suffix="g" value={fiber} onChangeText={setFiber} />
                  <NumberField label="Sugar" suffix="g" value={sugar} onChangeText={setSugar} />
                </View>
                <View style={styles.row}>
                  <NumberField label="Sodium" suffix="mg" value={sodium} onChangeText={setSodium} />
                  <View style={styles.rowItem} />
                </View>

                {parsePositiveNumber(calories) === 0 && (
                  <Text variant="caption" color={color("textSecondary")}>
                    Leave calories blank to calculate them from the macros.
                  </Text>
                )}
              </Surface>
            </View>
          )}
        </ScreenMainScrollView>

        {entryMode === "saved" ? null : (
          <ScreenFooter shadow={false}>
            <ScreenFooterButton
              onPress={() => void handleSave()}
              disabled={!canSave || isSaving}
            >
              {isSaving ? "Saving..." : "Save meal"}
            </ScreenFooterButton>
          </ScreenFooter>
        )}
      </KeyboardAvoidingView>
      <RequestFoodModal
        visible={isRequestingFood}
        onClose={() => { setIsRequestingFood(false); }}
      />
    </ScreenMain>
  );
}

/** A numeric field with a unit, empty meaning zero; in a row unless `fill` is false. */
function NumberField({
  label,
  suffix,
  value,
  onChangeText,
  fill = true,
}: {
  label: string;
  suffix: string;
  value: string;
  onChangeText: (text: string) => void;
  fill?: boolean;
}) {
  return (
    <TextInput
      {...(fill ? { containerStyle: styles.rowItem } : {})}
      label={label}
      placeholder="0"
      suffix={suffix}
      keyboardType="numeric"
      value={value}
      onChangeText={onChangeText}
    />
  );
}

const styles = StyleSheet.create({
  sectionStack: {
    marginTop: space.md,
    gap: space.md,
  },
  card: {
    gap: space.md,
  },
  overlineLabel: {
    marginTop: space.xs,
    paddingHorizontal: space.xs,
  },
  chipScroll: {
    marginTop: space.md,
    marginBottom: space.xs,
    marginHorizontal: -gutter,
    flexGrow: 0,
  },
  chipRow: {
    gap: space.sm,
    paddingHorizontal: gutter,
  },
  chip: {
    minHeight: space["2xl"] + space.md,
    paddingHorizontal: space.md,
  },
  row: {
    flexDirection: "row",
    gap: space.sm,
  },
  rowItem: {
    flex: 1,
  },
  hint: {
    marginTop: space.xs,
  },
  requestLink: {
    alignSelf: "flex-start",
    paddingHorizontal: 0,
  },
  multilineInput: {
    minHeight: space["4xl"] + space["3xl"],
    textAlignVertical: "top",
  },
});
