import { useMemo } from "react";
import { PlusIcon } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import Animated, { FadeIn, ReduceMotion } from "react-native-reanimated";
import { mealSlot } from "@/components/meal/mealSlot";
import IconTile from "@/components/ui/IconTile";
import { ROW_INSET } from "@/components/ui/ListRow";
import PressableScale from "@/components/ui/PressableScale";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import { captureSuggestions, suggestionMeta, type SuggestionSource } from "@/lib/capture/suggestions";
import { useAllMeals, useFavouriteFoods, useFrequentFoods, useProfile, useRecipes } from "@/lib/db/hooks";
import { mealTypeLabel } from "@/lib/meal/mealTypes";
import { radius, shadows, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { dayRollover, type MealType } from "@/shared/domain";

type Props = {
  query: string;
  slot: MealType;
  onLog: (source: SuggestionSource) => void;
};

/** Meals and foods to log again in one tap, above the capture bar while typing. Nothing when nothing matches. */
export default function CaptureSuggestions({ query, slot, onLog }: Props) {
  const { color } = useColors();
  const meals = useAllMeals();
  const recipes = useRecipes();
  const frequent = useFrequentFoods(30);
  const favourites = useFavouriteFoods();
  const rollover = dayRollover(useProfile().data);
  const suggestions = useMemo(
    () =>
      captureSuggestions({
        meals,
        recipes,
        foods: [...frequent, ...favourites.map(({ item }) => ({ item, timesLogged: 1 }))],
        query,
        slot,
        now: Date.now(),
      }),
    [meals, recipes, frequent, favourites, query, slot],
  );
  if (suggestions.length === 0) return null;
  const { family, icon } = mealSlot(slot);

  return (
    <Animated.View
      entering={FadeIn.duration(160).reduceMotion(ReduceMotion.System)}
      style={[styles.sheet, { backgroundColor: color("bg"), boxShadow: shadows.sheet }]}
    >
      <Text variant="overline" tone="textSecondary" style={styles.title}>
        {`${mealTypeLabel(slot, rollover)} · usual meals`.toUpperCase()}
      </Text>
      <Surface padding="none">
        {suggestions.map((suggestion, i) => (
          <View key={suggestion.key}>
            {i > 0 ? <View style={[styles.divider, { backgroundColor: color("border") }]} /> : null}
            <View style={styles.row}>
              <IconTile family={family} icon={icon} size={40} />
              <View style={styles.text}>
                <Text weight="600" numberOfLines={1}>
                  {suggestion.name}
                </Text>
                <Text variant="caption" tone="textSecondary" numberOfLines={1}>
                  {suggestionMeta(suggestion)}
                </Text>
              </View>
              <PressableScale
                feedback="light"
                hitSlop={space.sm}
                accessibilityRole="button"
                accessibilityLabel={`Log ${suggestion.name}, ${suggestionMeta(suggestion)}`}
                onPress={() => {
                  onLog(suggestion.source);
                }}
                style={[styles.add, { backgroundColor: color("fill") }]}
              >
                <PlusIcon size={18} strokeWidth={2.25} color={color("text")} />
              </PressableScale>
            </View>
          </View>
        ))}
      </Surface>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  sheet: {
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    paddingHorizontal: space.lg,
    paddingTop: space.lg,
    paddingBottom: space.xs,
    gap: space.sm,
  },
  title: { paddingHorizontal: space.xs },
  divider: { height: 1, marginStart: ROW_INSET },
  row: {
    minHeight: 60,
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    paddingVertical: 10,
    paddingHorizontal: ROW_INSET,
  },
  text: { flex: 1, minWidth: 0, gap: 2 },
  add: { width: 36, height: 36, borderRadius: radius.full, alignItems: "center", justifyContent: "center" },
});
