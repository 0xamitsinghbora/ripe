import { StyleSheet, View } from "react-native";
import Animated from "react-native-reanimated";
import { BookmarkIcon, PlusIcon, Trash2Icon } from "lucide-react-native";
import QuickFoodRow, { formatMacroLine } from "@/components/meal/QuickFoodRow";
import AlertDialog from "@/components/ui/AlertDialog";
import PressableScale from "@/components/ui/PressableScale";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import { useRecipes } from "@/lib/db/hooks";
import { deleteRecipe, type Recipe } from "@/lib/db/repositories/recipeRepository";
import { listExiting, listLayout } from "@/lib/ui/motion";
import { continuousCurve, radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";

type Props = {
  onLog: (recipe: Recipe) => void;
  disabled?: boolean;
};

/** Saved recipes: tap one to log it again, or delete it. */
export default function RecipeList({ onLog, disabled }: Props) {
  const { color } = useColors();
  const recipes = useRecipes();

  if (recipes.length === 0) {
    return (
      <Surface style={styles.empty}>
        <View style={[styles.emptyIcon, continuousCurve, { backgroundColor: color("diet", 0.16) }]}>
          <BookmarkIcon size={20} strokeWidth={1.9} color={color("diet")} />
        </View>
        <Text variant="headline">No recipes yet</Text>
        <Text variant="subhead" tone="textSecondary" style={styles.center}>
          Save meals you eat often, like your usual dal or office lunch, and log them again in one tap.
        </Text>
      </Surface>
    );
  }

  return (
    <Animated.View layout={listLayout} style={styles.list}>
      {recipes.map((recipe) => (
        <Animated.View key={recipe.id} exiting={listExiting} layout={listLayout}>
          <QuickFoodRow
            Icon={PlusIcon}
            title={recipe.name}
            subtitle={formatMacroLine(recipe.totalMacros)}
            detail={recipe.items.map((item) => item.name).join(", ")}
            disabled={disabled}
            onPress={() => {
              onLog(recipe);
            }}
            label={`Log ${recipe.name}`}
            trailing={
              <AlertDialog
                trigger={
                  <PressableScale hitSlop={8} style={styles.delete} accessibilityLabel="Delete">
                    <Trash2Icon size={18} strokeWidth={1.75} color={color("textTertiary")} />
                  </PressableScale>
                }
                destructive
                title="Delete recipe?"
                description={`"${recipe.name}" will be removed from your recipes. Meals you've already logged stay.`}
                onConfirm={() => {
                  deleteRecipe(recipe.id);
                }}
              />
            }
          />
        </Animated.View>
      ))}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  list: {
    gap: space.sm,
    marginTop: space.sm,
  },
  delete: {
    padding: space.md,
  },
  empty: {
    alignItems: "center",
    gap: space.sm,
    marginTop: space.sm,
  },
  emptyIcon: {
    width: 40,
    height: 40,
    borderRadius: radius.sm,
    alignItems: "center",
    justifyContent: "center",
  },
  center: {
    textAlign: "center",
  },
});
