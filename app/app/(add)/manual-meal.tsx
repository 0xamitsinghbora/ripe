import { useLocalSearchParams, useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";
import { KeyboardAvoidingView } from "react-native-keyboard-controller";

import Button from "@/components/ui/Button";
import { useSafeArea } from "@/components/ui/SafeArea";
import Text from "@/components/ui/Text";
import TextInput from "@/components/ui/TextInput";
import { Toast } from "@/components/ui/Toast";
import {
  ScreenFooter,
  ScreenFooterButton,
} from "@/components/ui/screen/ScreenFooter";
import {
  ScreenHeader,
  ScreenHeaderBackButton,
  ScreenHeaderTitle,
} from "@/components/ui/screen/ScreenHeader";
import {
  ScreenMain,
  ScreenMainScrollView,
  ScreenMainTitle,
} from "@/components/ui/screen/ScreenMain";
import RecipeList from "@/components/meal/RecipeList";
import QuickLogList from "@/components/meal/QuickLogList";
import { copyMeal, logFood } from "@/lib/db/repositories/foodShortcutsRepository";
import RequestFoodModal from "@/components/meal/RequestFoodModal";
import { logRecipe, type Recipe } from "@/lib/db/repositories/recipeRepository";
import { useFavouriteFoods, useFrequentFoods, useRecipes, useYesterdayMeals } from "@/lib/db/hooks";
import { logManualMeal } from "@/lib/meal/logManualMeal";
import { logDescriptionMeal } from "@/lib/meal/logDescriptionMeal";
import { MEAL_TYPE_OPTIONS, mealTypeLabel } from "@/lib/meal/mealTypes";
import type { MealItemInput, MealType } from "@/lib/db/types";
import logError from "@/lib/utils/logError";
import useLegacyColor from "@/lib/ui/useLegacyColor";
import { useTranslation } from "@/lib/i18n";

type EntryMode = "saved" | "quick" | "describe" | "nutrition";

const ENTRY_MODES: { mode: EntryMode; label: string }[] = [
  { mode: "saved", label: "quickLog.tab" },
  { mode: "quick", label: "quickAdd.tab" },
  { mode: "describe", label: "manualMeal.describeFood" },
  { mode: "nutrition", label: "manualMeal.enterNutrition" },
];

function isEntryMode(value: unknown): value is EntryMode {
  return ENTRY_MODES.some((m) => m.mode === value);
}

/** Parses a numeric text field, treating blanks and junk as 0. */
function parseNumber(value: string): number {
  const n = parseFloat(value.replace(",", "."));
  return Number.isFinite(n) && n > 0 ? n : 0;
}

export default function ManualMealScreen() {
  const getColor = useLegacyColor();
  const router = useRouter();
  const { t } = useTranslation();
  const insets = useSafeArea();

  const params = useLocalSearchParams<{ mode?: string }>();
  const hasRecipes = useRecipes().length > 0;
  const hasFavourites = useFavouriteFoods().length > 0;
  const hasFrequent = useFrequentFoods(1).length > 0;
  const hasYesterday = useYesterdayMeals().length > 0;
  const hasShortcuts = hasRecipes || hasFavourites || hasFrequent || hasYesterday;
  // One-tap shortcuts first once there are some; a deep link may pick the tab.
  const [entryMode, setEntryMode] = useState<EntryMode>(
    isEntryMode(params.mode) ? params.mode : hasShortcuts ? "saved" : "describe",
  );
  const [isRequestingFood, setIsRequestingFood] = useState(false);
  const [mealType, setMealType] = useState<MealType | undefined>(undefined);
  const [isSaving, setIsSaving] = useState(false);

  // Describe mode fields
  const [description, setDescription] = useState("");
  const [calorieOverride, setCalorieOverride] = useState("");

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
    if (entryMode === "quick") {
      return (
        parseNumber(calories) > 0 ||
        parseNumber(protein) > 0 ||
        parseNumber(carbs) > 0 ||
        parseNumber(fat) > 0
      );
    }
    const hasNutrition =
      parseNumber(calories) > 0 ||
      parseNumber(protein) > 0 ||
      parseNumber(carbs) > 0 ||
      parseNumber(fat) > 0;
    return name.trim().length > 0 && hasNutrition;
  }, [entryMode, description, name, calories, protein, carbs, fat]);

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

  const handleLogFood = (item: MealItemInput, method: "favourite" | "frequent") => {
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
    setIsSaving(true);

    try {
      let mealId: string;

      if (entryMode === "describe") {
        mealId = await logDescriptionMeal({
          mealType,
          description: description.trim(),
          calorieOverride: parseNumber(calorieOverride) || undefined,
        });
      } else if (entryMode === "quick") {
        mealId = logManualMeal({
          mealType,
          name: name.trim() || t("quickAdd.defaultName"),
          calories: parseNumber(calories),
          protein: parseNumber(protein),
          carbs: parseNumber(carbs),
          fat: parseNumber(fat),
          method: "quick_add",
        });
      } else {
        mealId = logManualMeal({
          mealType,
          name: name.trim(),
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
      Toast.show({
        text:
          entryMode === "describe"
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
        <ScreenHeader>
          <ScreenHeaderBackButton />
          <ScreenHeaderTitle revealOnScroll title={t("manualMeal.addMeal")} />
        </ScreenHeader>

        <ScreenMainScrollView safeAreaProps={{ edges: ["left", "right"] }}>
          <ScreenMainTitle
            title={t("manualMeal.title")}
            description={t("manualMeal.description")}
          />

          {/* Entry mode toggle */}
          <View style={styles.pillRow}>
            {ENTRY_MODES.map(({ mode, label }) => (
              <Button
                key={mode}
                size="sm"
                variant={entryMode === mode ? "primary" : "secondary"}
                style={styles.pill}
                onPress={() => { setEntryMode(mode); }}
              >
                <Text
                  size="14"
                  weight="600"
                  color={entryMode === mode ? getColor("background") : getColor("foreground")}
                >
                  {t(label)}
                </Text>
              </Button>
            ))}
          </View>

          {/* Meal type selector */}
          <Text size="14" weight="600" style={styles.sectionLabel}>
            {t("manualMeal.mealType")}
          </Text>
          <View style={styles.pillRow}>
            {MEAL_TYPE_OPTIONS.map((option) => {
              const selected = mealType === option.value;
              return (
                <Button
                  key={option.value}
                  size="sm"
                  variant={selected ? "primary" : "secondary"}
                  style={styles.pill}
                  onPress={() => {
                    setMealType(selected ? undefined : option.value);
                  }}
                >
                  <Text
                    size="14"
                    weight="600"
                    color={
                      selected ? getColor("background") : getColor("foreground")
                    }
                  >
                    {mealTypeLabel(option.value)}
                  </Text>
                </Button>
              );
            })}
          </View>

          {entryMode === "saved" ? (
            <>
              <QuickLogList onCopyMeal={handleCopyMeal} onLogFood={handleLogFood} disabled={isSaving} />
              <Text size="14" weight="600" style={styles.recipesLabel}>
                {t("recipes.myRecipes")}
              </Text>
              <RecipeList onLog={handleLogRecipe} disabled={isSaving} />
              <Text size="12" color={getColor("mutedForeground")} style={styles.hint}>
                {t("recipes.howToSave")}
              </Text>
            </>
          ) : entryMode === "quick" ? (
            <>
              <View style={styles.field}>
                <TextInput
                  label={t("nutrition.calories")}
                  placeholder="0"
                  suffix="kcal"
                  keyboardType="numeric"
                  value={calories}
                  onChangeText={setCalories}
                  autoFocus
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
                  label={t("quickAdd.label")}
                  placeholder={t("quickAdd.defaultName")}
                  value={name}
                  onChangeText={setName}
                />
              </View>
              <Text size="12" color={getColor("mutedForeground")} style={styles.hint}>
                {t("quickAdd.hint")}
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
                  style={styles.multilineInput}
                />
              </View>

              <Text
                size="12"
                color={getColor("mutedForeground")}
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
                <Text size="12" weight="600" color={getColor("primary")}>
                  {t("requestFood.link")}
                </Text>
              </Button>

              <Text size="14" weight="600" style={styles.sectionLabel}>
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
              <Text
                size="12"
                color={getColor("mutedForeground")}
                style={styles.hint}
              >
                {t("manualMeal.overrideHint")}
              </Text>
            </>
          ) : (
            <>
              <View style={styles.field}>
                <TextInput
                  label={t("manualMeal.mealOrIngredients")}
                  placeholder={t("manualMeal.mealHint")}
                  value={name}
                  onChangeText={setName}
                />
              </View>

              <Text size="14" weight="600" style={styles.sectionLabel}>
                {t("manualMeal.nutrition")}
              </Text>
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
              </View>
              <View style={styles.row}>
                <TextInput
                  containerStyle={styles.rowItem}
                  label={t("nutrition.fat")}
                  placeholder="0"
                  suffix="g"
                  keyboardType="numeric"
                  value={fat}
                  onChangeText={setFat}
                />
                <View style={styles.rowItem} />
              </View>

              <Text size="14" weight="600" style={styles.sectionLabel}>
                More (optional)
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
                <Text
                  size="12"
                  color={getColor("mutedForeground")}
                  style={styles.hint}
                >
                  {t("manualMeal.blankCalories")}
                </Text>
              )}
            </>
          )}
        </ScreenMainScrollView>

        {entryMode === "saved" ? null : (
          <ScreenFooter style={{ boxShadow: [] }}>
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
  pillRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginBottom: 8,
  },
  pill: {
    paddingHorizontal: 16,
  },
  field: {
    marginTop: 8,
  },
  row: {
    flexDirection: "row",
    gap: 12,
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
