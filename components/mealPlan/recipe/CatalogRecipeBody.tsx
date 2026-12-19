import { StyleSheet, View } from "react-native";
import ListSection from "@/components/ui/ListSection";
import Text from "@/components/ui/Text";
import type { CatalogRecipe } from "@/lib/mealPlan/catalogMeal";
import { space } from "@/lib/ui/tokens";
import { RecipeSteps, RecipeTips } from "./RecipeSteps";

/** The ingredients, steps and tips of a craving or an imported recipe. */
export default function CatalogRecipeBody({ recipe }: { recipe: CatalogRecipe }) {
  const keeps = recipe.batchPrepNotes;
  const tips = [...recipe.tips, ...(keeps ? [`Keeps ${keeps.fridgeLifeDays} days in the fridge. ${keeps.reheatMethod}`] : [])];
  return (
    <>
      <ListSection title="Ingredients">
        {recipe.ingredients.map((item, index) => (
          <View key={`${item.name}-${index}`} style={styles.row}>
            <Text variant="callout" weight="600" style={styles.name}>
              {item.name}
            </Text>
            <Text variant="subhead" weight="500" tone="textSecondary" numeric style={styles.amount}>
              {item.amount}
            </Text>
          </View>
        ))}
      </ListSection>
      {recipe.steps.length > 0 ? <RecipeSteps steps={recipe.steps} /> : null}
      <RecipeTips tips={tips} />
    </>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: space.md, minHeight: 52, paddingHorizontal: 14, paddingVertical: space.sm },
  name: { flex: 1, minWidth: 0 },
  amount: { flexShrink: 0, maxWidth: "42%", textAlign: "right" },
});
