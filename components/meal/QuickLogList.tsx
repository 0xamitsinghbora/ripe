import { useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";
import Animated from "react-native-reanimated";
import { CopyPlusIcon, PlusIcon, StarIcon } from "lucide-react-native";
import Text from "@/components/ui/Text";
import TextInput from "@/components/ui/TextInput";
import generateId from "@/lib/db/id";
import { offlineFoodItem, searchOfflineFoods } from "@/lib/food/offlineFoods";
import { useFavouriteFoods, useFrequentFoods, useProfile, useYesterdayMeals } from "@/lib/db/hooks";
import { removeFavouriteFood } from "@/lib/db/repositories/foodShortcutsRepository";
import { type Macros, type MealItemInput, dayRollover } from "@/shared/domain";
import { formatAmount } from "@/lib/food/formatAmount";
import { mealTypeLabel } from "@/lib/meal/mealTypes";
import { listExiting, listLayout } from "@/lib/ui/motion";
import { space } from "@/lib/ui/tokens";
import QuickFoodRow, { formatMacroLine } from "./QuickFoodRow";

type Props = {
  onCopyMeal: (mealId: string) => void;
  onLogFood: (item: MealItemInput) => void;
  disabled?: boolean;
};

function itemMacros(item: MealItemInput): Macros {
  const f = item.grams / 100;
  const m = item.macrosPer100g;
  return { calories: m.calories * f, protein: m.protein * f, carbs: m.carbs * f, fat: m.fat * f };
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <Text variant="subhead" tone="textSecondary" style={styles.sectionTitle}>
        {title}
      </Text>
      <View style={styles.list}>{children}</View>
    </View>
  );
}

/**
 * One-tap ways to log what the user already eats: yesterday's meals, starred
 * foods and foods they log often. Sections with nothing in them are hidden.
 */
export default function QuickLogList({ onCopyMeal, onLogFood, disabled }: Props) {
  const rollover = dayRollover(useProfile().data);
  const line = formatMacroLine;
  // Indian foods bundled in the app: found and logged with no internet.
  const [query, setQuery] = useState("");
  const found = useMemo(() => searchOfflineFoods(query), [query]);
  const yesterday = useYesterdayMeals();
  const favourites = useFavouriteFoods();
  const favouriteIds = new Set(favourites.map((f) => f.id));
  // A starred food already has its own row.
  const frequent = useFrequentFoods(10).filter((f) => !favouriteIds.has(f.id)).slice(0, 6);

  return (
    <>
      <TextInput
        label="Search Indian foods"
        placeholder="Dal, roti, curd, boiled egg…"
        value={query}
        onChangeText={setQuery}
        returnKeyType="search"
        autoCorrect={false}
      />
      {query.trim().length > 0 && (
        <Section title="Foods">
          {found.length === 0 ? (
            <Text variant="caption" tone="textSecondary">
              Nothing found. Try another name, or describe the meal.
            </Text>
          ) : (
            found.map((food) => {
              const item = offlineFoodItem(food, food.name);
              return (
                <QuickFoodRow
                  key={food.name}
                  Icon={PlusIcon}
                  title={food.name}
                  subtitle={line(itemMacros(item))}
                  detail={formatAmount(food.name, item.grams)}
                  label={`Log ${food.name}`}
                  disabled={disabled}
                  onPress={() => {
                    onLogFood(offlineFoodItem(food, generateId()));
                    setQuery("");
                  }}
                />
              );
            })
          )}
        </Section>
      )}

      {yesterday.length > 0 && (
        <Section title="Same as yesterday">
          {yesterday.map((meal) => (
            <QuickFoodRow
              key={meal.id}
              Icon={CopyPlusIcon}
              title={meal.name ?? "Meal"}
              subtitle={line(meal.totalMacros)}
              detail={meal.mealType ? mealTypeLabel(meal.mealType, rollover) : undefined}
              label={`Log ${meal.name ?? "Meal"} again`}
              disabled={disabled}
              onPress={() => {
                onCopyMeal(meal.id);
              }}
            />
          ))}
        </Section>
      )}

      {favourites.length > 0 && (
        <Section title="Favourites">
          {favourites.map((food) => (
            <Animated.View key={food.id} exiting={listExiting} layout={listLayout}>
              <QuickFoodRow
                Icon={StarIcon}
                title={food.item.name}
                subtitle={line(itemMacros(food.item))}
                detail={formatAmount(food.item.name, food.item.grams)}
                label={`Log ${food.item.name}`}
                disabled={disabled}
                onPress={() => {
                  onLogFood(food.item);
                }}
                onRemove={() => {
                  removeFavouriteFood(food.id);
                }}
                removeLabel="Remove from favourites"
              />
            </Animated.View>
          ))}
        </Section>
      )}

      {frequent.length > 0 && (
        <Section title="You log these often">
          {frequent.map((food) => (
            <QuickFoodRow
              key={food.id}
              Icon={PlusIcon}
              title={food.item.name}
              subtitle={line(itemMacros(food.item))}
              detail={food.timesLogged === 1 ? `${formatAmount(food.item.name, food.item.grams)} · logged ${food.timesLogged} time` : `${formatAmount(food.item.name, food.item.grams)} · logged ${food.timesLogged} times`}
              label={`Log ${food.item.name}`}
              disabled={disabled}
              onPress={() => {
                onLogFood(food.item);
              }}
            />
          ))}
        </Section>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  section: {
    marginTop: space.md,
  },
  sectionTitle: {
    fontWeight: "600",
    marginBottom: space.xs,
  },
  list: {
    gap: space.sm,
  },
});
