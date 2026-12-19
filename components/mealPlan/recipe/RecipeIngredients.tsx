import { CheckIcon } from "lucide-react-native";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import ListSection from "@/components/ui/ListSection";
import PressableRow from "@/components/ui/PressableRow";
import Stepper from "@/components/ui/Stepper";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import { isLikelyAtHome, scaleAmount } from "@/lib/mealPlan/recipeAmounts";
import { radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import type { MealRecipe } from "@/shared/api";
import type { PantryStaple } from "@/shared/domain";

const MAX_SERVINGS = 8;

type Props = {
  ingredients: MealRecipe["ingredients"];
  pantry: PantryStaple[] | undefined;
};

/** What to take out, for as many people as are eating. A tick means it's at home. */
export default function RecipeIngredients({ ingredients, pantry }: Props) {
  const { color } = useColors();
  const [servings, setServings] = useState(1);
  const [atHome, setAtHome] = useState(
    () => new Set(ingredients.filter((item) => isLikelyAtHome(item.name, pantry)).map((item) => item.name)),
  );
  const toggle = (name: string) => {
    setAtHome((now) => {
      const next = new Set(now);
      if (!next.delete(name)) next.add(name);
      return next;
    });
  };

  return (
    <View style={styles.wrap}>
      <Surface style={styles.servings}>
        <View style={styles.text}>
          <Text weight="700">Servings</Text>
          {servings > 1 ? (
            <Text variant="caption" tone="textSecondary">
              The steps are written for one.
            </Text>
          ) : null}
        </View>
        <Stepper
          value={servings}
          label={String(servings)}
          min={1}
          max={MAX_SERVINGS}
          accessibilityLabel="Servings"
          onDecrement={() => {
            setServings((now) => now - 1);
          }}
          onIncrement={() => {
            setServings((now) => now + 1);
          }}
        />
      </Surface>
      <ListSection title="Ingredients" footer="Tick what you have at home.">
        {ingredients.map((item, index) => {
          const isHome = atHome.has(item.name);
          const amount = scaleAmount(item.amount, servings);
          return (
            <PressableRow
              key={`${item.name}-${index}`}
              feedback="selection"
              accessibilityRole="checkbox"
              accessibilityState={{ checked: isHome }}
              accessibilityLabel={`${item.name}, ${amount}`}
              onPress={() => {
                toggle(item.name);
              }}
              style={styles.row}
            >
              <View
                style={[
                  styles.check,
                  isHome
                    ? { backgroundColor: color("accent"), borderColor: color("accent") }
                    : { borderColor: color("textTertiary") },
                ]}
              >
                {isHome ? <CheckIcon size={12} strokeWidth={3} color={color("onAccent")} /> : null}
              </View>
              <Text variant="callout" weight="600" style={styles.text}>
                {item.name}
              </Text>
              <Text variant="subhead" weight="500" tone="textSecondary" numeric style={styles.amount}>
                {amount}
              </Text>
              {isHome ? null : (
                <View style={[styles.buy, { backgroundColor: color("fill") }]}>
                  <Text variant="caption" weight="700" tone="textSecondary">
                    Buy
                  </Text>
                </View>
              )}
            </PressableRow>
          );
        })}
      </ListSection>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space["2xl"] },
  servings: { flexDirection: "row", alignItems: "center", gap: space.md },
  text: { flex: 1, minWidth: 0 },
  row: { flexDirection: "row", alignItems: "center", gap: space.md, minHeight: 52, paddingHorizontal: 14, paddingVertical: space.sm },
  check: { width: 20, height: 20, borderRadius: radius.full, borderWidth: 2, alignItems: "center", justifyContent: "center" },
  amount: { flexShrink: 0, maxWidth: "36%", textAlign: "right" },
  buy: { paddingHorizontal: space.sm, paddingVertical: 2, borderRadius: radius.full },
});
