import { StarIcon } from "lucide-react-native";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import Button from "@/components/ui/Button";
import ListSection from "@/components/ui/ListSection";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import TileRow from "@/components/ui/TileRow";
import { lighterNote, type CatalogRecipe } from "@/lib/mealPlan/catalogMeal";
import { plannedDifference } from "@/lib/mealPlan/ownDish";
import { space } from "@/lib/ui/tokens";
import CatalogRecipeBody from "./CatalogRecipeBody";
import RecipeNumbers from "./RecipeNumbers";
import RecipeRating from "./RecipeRating";
import { formatInteger } from "@/shared/math";

type Props = {
  recipe: CatalogRecipe;
  /** "Dinner", when the craving is for a planned meal. */
  slot?: string;
  /** Calories of the planned meal it would replace. */
  plannedCalories?: number;
  /** What the usual version would cost the next days. */
  realThingNote?: string;
  onSwap: () => void;
  onSave: () => void;
  onRealThing: () => void;
};

/** The version that fits, what it changes, and the real dish as an honest second choice. */
export default function CravingResult({ recipe, slot, plannedCalories, realThingNote, onSwap, onSave, onRealThing }: Props) {
  const [isOpen, setIsOpen] = useState(false);
  const { nutrition, usual } = recipe;
  const lead = [
    nutrition ? plannedDifference(nutrition.calories, plannedCalories, slot) : undefined,
    recipe.tips.at(0),
    lighterNote(recipe),
  ]
    .filter(Boolean)
    .join(" ");
  const minutes = recipe.prepMinutes + recipe.cookMinutes;
  const facts = [
    minutes > 0 ? `${minutes} min` : undefined,
    recipe.estimatedCostInr ? `About ₹${Math.round(recipe.estimatedCostInr)}` : undefined,
  ].filter((fact) => fact !== undefined);
  const canSwap = slot !== undefined && nutrition !== undefined;

  return (
    <View style={styles.stack}>
      <Surface style={styles.card}>
        <View style={styles.title}>
          <Text variant="overline" tone="textSecondary">
            {slot ? `For your ${slot.toLowerCase()}` : "Your recipe"}
          </Text>
          <Text variant="title2" weight="800" accessibilityRole="header">
            {recipe.name}
          </Text>
          {facts.length > 0 ? (
            <Text variant="subhead" weight="500" tone="textSecondary" numeric>
              {facts.join(" · ")}
            </Text>
          ) : null}
        </View>
        {nutrition ? <RecipeNumbers nutrition={nutrition} /> : null}
        {lead ? (
          <Text variant="subhead" weight="500">
            {lead}
          </Text>
        ) : null}
        <View style={styles.actions}>
          <Button style={styles.grow} onPress={canSwap ? onSwap : onSave}>
            {canSwap ? `Swap into ${slot.toLowerCase()}` : "Save recipe"}
          </Button>
          <Button
            variant="secondary"
            style={canSwap ? undefined : styles.grow}
            accessibilityState={{ expanded: isOpen }}
            onPress={() => {
              setIsOpen(!isOpen);
            }}
          >
            {isOpen ? "Hide recipe" : "See recipe"}
          </Button>
        </View>
      </Surface>
      {isOpen ? (
        <>
          <CatalogRecipeBody recipe={recipe} />
          {canSwap ? (
            <Button variant="secondary" onPress={onSave}>
              Save recipe
            </Button>
          ) : null}
          <RecipeRating recipeId={recipe.id} />
        </>
      ) : null}
      {usual && realThingNote ? (
        <ListSection>
          <TileRow
            family="carbs"
            icon={StarIcon}
            title="Or have the real thing"
            subtitle={`${formatInteger(usual.calories)} kcal. ${realThingNote}`}
            onPress={onRealThing}
          />
        </ListSection>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: space["2xl"] },
  card: { gap: space.lg },
  title: { gap: space.xs },
  actions: { flexDirection: "row", gap: space.sm },
  grow: { flex: 1 },
});
