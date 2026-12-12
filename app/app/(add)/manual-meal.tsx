import { useLocalSearchParams, useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { KeyboardAvoidingView } from "react-native-keyboard-controller";

import Button from "@/components/ui/Button";
import PressableScale from "@/components/ui/PressableScale";
import SegmentedControl from "@/components/ui/SegmentedControl";
import { useSafeArea } from "@/components/ui/SafeArea";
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
import type { MealItemInput, MealType } from "@/lib/db/types";
import logError from "@/lib/utils/logError";
import { ApiRequestError } from "@/lib/api/errors";
import { radius } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { useTranslation } from "@/lib/i18n";

/**
 * Three ways in: a past meal or saved food, a description, or the numbers.
 * ("Quick add", calories alone, is the numbers mode with only calories filled.)
 */
type EntryMode = "saved" | "describe" | "nutrition";

const ENTRY_MODES: { mode: EntryMode; label: string }[] = [
  { mode: "saved", label: "manualMeal.modeSaved" },
  { mode: "describe", label: "manualMeal.modeDescribe" },
  { mode: "nutrition", label: "manualMeal.modeMacros" },
];

/** A deep link's mode; the old "quick" (widget, + menu) opens the numbers. */
function entryModeOf(value: unknown): EntryMode | undefined {
  if (value === "quick") return "nutrition";
  return ENTRY_MODES.find((m) => m.mode === value)?.mode;
}

/** Parses a numeric text field, treating blanks and junk as 0. */
function parseNumber(value: string): number {
  const n = parseFloat(value.replace(",", "."));
  return Number.isFinite(n) && n > 0 ? n : 0;
}

export default function ManualMealScreen() {
  const { color } = useColors();
  const router = useRouter();
  const { t } = useTranslation();
  const insets = useSafeArea();

  const params = useLocalSearchParams<{ mode?: string }>();
  const hasRecipes = useRecipes().length > 0;
  const hasFavourites = useFavouriteFoods().length > 0;
  const frequentFoods = useFrequentFoods(30);
  const hasFrequent = frequentFoods.length > 0;
  const frequentFoodNames = useMemo(
    () => frequentFoods.map((food) => food.item.name.en),
    [frequentFoods],
  );
  const hasYesterday = useYesterdayMeals().length > 0;
  const hasShortcuts = hasRecipes || hasFavourites || hasFrequent || hasYesterday;
  // One-tap shortcuts first once there are some; a deep link may pick the tab.
  const [entryMode, setEntryMode] = useState<EntryMode>(
    entryModeOf(params.mode) ?? (hasShortcuts ? "saved" : "describe"),
  );
  const [isRequestingFood, setIsRequestingFood] = useState(false);
  const rollover = useProfile().data?.dayRolloverMinutes ?? 0;
  // Always set, guessed from the clock (adjusted for shift rollover, ISS-090),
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
      parseNumber(calories) > 0 ||
      parseNumber(protein) > 0 ||
      parseNumber(carbs) > 0 ||
      parseNumber(fat) > 0
    );
  }, [entryMode, description, calories, protein, carbs, fat]);

  const handleLogRecipe = (recipe: Recipe) => {
    if (isSaving) return;
    try {
      const mealId = logRecipe(recipe.id, mealType);
      router.replace({ pathname: "/app/(meal)/meal", params: { mealId } });
    } catch (error) {
      logError("Recipe log error", error);
      Toast.show({ text: t("errors.generic"), variant: "error" });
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
      Toast.show({ text: t("errors.generic"), variant: "error" });
    }
  };

  const handleLogFood = (item: MealItemInput, method: "favourite" | "frequent" | "search") => {
    if (isSaving) return;
    try {
      openMeal(logFood(item, method, mealType));
    } catch (error) {
      logError("Log food error", error);
      Toast.show({ text: t("errors.generic"), variant: "error" });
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
          calorieOverride: parseNumber(calorieOverride) || undefined,
        });
      } else {
        // Unnamed: a quick add, as it was before the two modes were merged.
        const named = name.trim().length > 0;
        mealId = logManualMeal({
          mealType,
          name: named ? name.trim() : t("quickAdd.defaultName"),
          ...(named ? {} : { method: "quick_add" as const }),
          calories: parseNumber(calories),
          protein: parseNumber(protein),
          carbs: parseNumber(carbs),
          fat: parseNumber(fat),
          fiber: parseNumber(fiber),
          sugar: parseNumber(sugar),
          sodium: parseNumber(sodium),
        });
      }

      router.replace({ pathname: "/app/(meal)/meal", params: { mealId } });
    } catch (error) {
      logError("Manual meal save error", error);
      // Offline, "be more specific" sent people rewording a description the
      // server never saw (ISS-025): say it needs a connection, and what works without one.
      const unreachable =
        error instanceof ApiRequestError && (error.code === "offline" || error.code === "timeout");
      Toast.show({
        text: unreachable
          ? t("manualMeal.describeOffline")
          : entryMode === "describe"
            ? t("manualMeal.identifyFailed")
            : t("errors.generic"),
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
            options={ENTRY_MODES.map(({ label }) => t(label))}
            selectedOption={t(ENTRY_MODES.find((m) => m.mode === entryMode)?.label ?? "manualMeal.modeDescribe")}
            onChange={(label) => {
              const mode = ENTRY_MODES.find((m) => t(m.label) === label)?.mode;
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
            {MEAL_TYPE_OPTIONS.map((option) => {
              const selected = mealType === option.value;
              return (
                <PressableScale
                  key={option.value}
                  feedback="selection"
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  onPress={() => {
                    setMealType(option.value);
                  }}
                  style={[styles.chip, { backgroundColor: selected ? color("text") : color("fill") }]}
                >
                  <Text variant="subhead" weight="600" color={selected ? color("bg") : color("text")}>
                    {mealTypeLabel(option.value, rollover)}
                  </Text>
                </PressableScale>
              );
            })}
          </ScrollView>

          {entryMode === "saved" ? (
            <>
              <QuickLogList onCopyMeal={handleCopyMeal} onLogFood={handleLogFood} disabled={isSaving} />
              <Text variant="subhead" weight="600" style={styles.recipesLabel}>
                {t("recipes.myRecipes")}
              </Text>
              <RecipeList onLog={handleLogRecipe} disabled={isSaving} />
              <Text variant="caption" color={color("textSecondary")} style={styles.hint}>
                {t("recipes.howToSave")}
              </Text>
            </>
          ) : entryMode === "describe" ? (
            <>
              <View style={styles.field}>
                <TextInput
                  label={t("manualMeal.whatAte")}
                  placeholder={t("manualMeal.whatAteHint")}
                  value={description}
                  onChangeText={setDescription}
                  multiline
                  autoFocus
                  style={styles.multilineInput}
                />
              </View>
              <View style={styles.voiceRow}>
                <VoiceInputButton
                  isListening={voice.isListening}
                  onPress={() => void voice.toggle(description)}
                  disabled={isSaving}
                />
              </View>
              <VoicePermissionBanner
                visible={voice.permissionDenied}
                message={t("voiceWorkout.permissionBanner")}
                actionLabel={t("voiceWorkout.openSettings")}
                onOpenSettings={voice.openAppSettings}
              />

              <Text variant="caption"
                color={color("textSecondary")}
                style={styles.hint}
              >
                {t("manualMeal.describeHint")}
              </Text>
              <Button
                variant="text"
                size="sm"
                style={styles.requestLink}
                onPress={() => { setIsRequestingFood(true); }}
              >
                <Text variant="caption" color={color("accent")}>
                  {t("requestFood.link")}
                </Text>
              </Button>

              <Text variant="subhead" weight="600" style={styles.sectionLabel}>
                {t("manualMeal.calorieOverride")}
              </Text>
              <View style={styles.field}>
                <TextInput
                  label={t("nutrition.calories")}
                  placeholder={t("manualMeal.auto")}
                  suffix="kcal"
                  keyboardType="numeric"
                  value={calorieOverride}
                  onChangeText={setCalorieOverride}
                />
              </View>
              <Text variant="caption"
                color={color("textSecondary")}
                style={styles.hint}
              >
                {t("manualMeal.overrideHint")}
              </Text>
            </>
          ) : (
            <>
              <View style={styles.field}>
                <TextInput
                  label={t("nutrition.calories")}
                  placeholder="0"
                  suffix="kcal"
                  keyboardType="numeric"
                  value={calories}
                  onChangeText={setCalories}
                />
              </View>
              <View style={styles.row}>
                <TextInput
                  containerStyle={styles.rowItem}
                  label={t("nutrition.protein")}
                  placeholder="0"
                  suffix="g"
                  keyboardType="numeric"
                  value={protein}
                  onChangeText={setProtein}
                />
                <TextInput
                  containerStyle={styles.rowItem}
                  label={t("nutrition.carbs")}
                  placeholder="0"
                  suffix="g"
                  keyboardType="numeric"
                  value={carbs}
                  onChangeText={setCarbs}
                />
                <TextInput
                  containerStyle={styles.rowItem}
                  label={t("nutrition.fat")}
                  placeholder="0"
                  suffix="g"
                  keyboardType="numeric"
                  value={fat}
                  onChangeText={setFat}
                />
              </View>

              <View style={styles.field}>
                <TextInput
                  label={t("manualMeal.nameOptional")}
                  placeholder={t("manualMeal.mealHint")}
                  value={name}
                  onChangeText={setName}
                />
              </View>
              <Text variant="caption" color={color("textSecondary")} style={styles.hint}>
                {t("quickAdd.hint")}
              </Text>

              <Text variant="subhead" weight="600" style={styles.sectionLabel}>
                {t("manualMeal.moreOptional")}
              </Text>
              <View style={styles.row}>
                <TextInput
                  containerStyle={styles.rowItem}
                  label={t("nutrition.fiber")}
                  placeholder="0"
                  suffix="g"
                  keyboardType="numeric"
                  value={fiber}
                  onChangeText={setFiber}
                />
                <TextInput
                  containerStyle={styles.rowItem}
                  label={t("nutrition.sugar")}
                  placeholder="0"
                  suffix="g"
                  keyboardType="numeric"
                  value={sugar}
                  onChangeText={setSugar}
                />
              </View>
              <View style={styles.row}>
                <TextInput
                  containerStyle={styles.rowItem}
                  label={t("nutrition.sodium")}
                  placeholder="0"
                  suffix="mg"
                  keyboardType="numeric"
                  value={sodium}
                  onChangeText={setSodium}
                />
                <View style={styles.rowItem} />
              </View>

              {parseNumber(calories) === 0 && (
                <Text variant="caption"
                  color={color("textSecondary")}
                  style={styles.hint}
                >
                  {t("manualMeal.blankCalories")}
                </Text>
              )}
            </>
          )}
        </ScreenMainScrollView>

        {entryMode === "saved" ? null : (
          <ScreenFooter style={{ boxShadow: "none" }}>
            <ScreenFooterButton
              onPress={() => void handleSave()}
              disabled={!canSave || isSaving}
            >
              {isSaving ? t("manualMeal.saving") : t("manualMeal.save")}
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

const styles = StyleSheet.create({
  sectionLabel: {
    marginTop: 8,
    marginBottom: 12,
  },
  recipesLabel: {
    marginTop: 20,
  },
  chipScroll: {
    marginTop: 12,
    marginBottom: 4,
    marginHorizontal: -16,
    flexGrow: 0,
  },
  chipRow: {
    gap: 8,
    paddingHorizontal: 16,
  },
  chip: {
    minHeight: 36,
    paddingHorizontal: 14,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
  },
  field: {
    marginTop: 8,
  },
  voiceRow: {
    marginTop: 12,
  },
  row: {
    flexDirection: "row",
    gap: 8,
    marginTop: 8,
  },
  rowItem: {
    flex: 1,
  },
  hint: {
    marginTop: 12,
  },
  requestLink: {
    alignSelf: "flex-start",
    marginTop: 4,
    paddingHorizontal: 0,
  },
  multilineInput: {
    minHeight: 80,
    textAlignVertical: "top",
  },
});
