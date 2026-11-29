import { StyleSheet, View } from "react-native";
import { BookmarkIcon, PlusIcon, Trash2Icon } from "lucide-react-native";
import AlertDialog from "@/components/ui/AlertDialog";
import PressableScale from "@/components/ui/PressableScale";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import { useRecipes } from "@/lib/db/hooks";
import { deleteRecipe, type Recipe } from "@/lib/db/repositories/recipeRepository";
import { useTranslation } from "@/lib/i18n";
import { radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";

type Props = {
  onLog: (recipe: Recipe) => void;
  disabled?: boolean;
};

/** Saved recipes: tap one to log it again, or delete it. */
export default function RecipeList({ onLog, disabled }: Props) {
  const { t } = useTranslation();
  const { color } = useColors();
  const recipes = useRecipes();

  if (recipes.length === 0) {
    return (
      <Surface style={styles.empty}>
        <BookmarkIcon size={22} strokeWidth={1.75} color={color("textSecondary")} />
        <Text variant="headline">{t("recipes.emptyTitle")}</Text>
        <Text variant="subhead" tone="textSecondary" style={styles.center}>
          {t("recipes.emptyMsg")}
        </Text>
      </Surface>
    );
  }

  return (
    <View style={styles.list}>
      {recipes.map((recipe) => (
        <Surface key={recipe.id} padding="none" style={styles.row}>
          <PressableScale
            style={styles.main}
            disabled={disabled}
            onPress={() => {
              onLog(recipe);
            }}
            accessibilityRole="button"
            accessibilityLabel={t("recipes.logRecipe", { name: recipe.name })}
          >
            <View style={[styles.add, { backgroundColor: color("fill") }]}>
              <PlusIcon size={18} strokeWidth={2.25} color={color("text")} />
            </View>
            <View style={styles.flex}>
              <Text variant="headline" numberOfLines={1}>
                {recipe.name}
              </Text>
              <Text variant="caption" tone="textSecondary" numeric>
                {Math.round(recipe.totalMacros.calories)} kcal · {Math.round(recipe.totalMacros.protein)}g P ·{" "}
                {Math.round(recipe.totalMacros.carbs)}g C · {Math.round(recipe.totalMacros.fat)}g F
              </Text>
              <Text variant="caption" tone="textTertiary" numberOfLines={1}>
                {recipe.items.map((item) => item.name.en).join(", ")}
              </Text>
            </View>
          </PressableScale>
          <AlertDialog
            trigger={
              <PressableScale hitSlop={8} style={styles.delete} accessibilityLabel={t("common.delete")}>
                <Trash2Icon size={18} strokeWidth={1.75} color={color("textTertiary")} />
              </PressableScale>
            }
            destructive
            title={t("recipes.deleteTitle")}
            description={t("recipes.deleteDescription", { name: recipe.name })}
            onConfirm={() => {
              deleteRecipe(recipe.id);
            }}
          />
        </Surface>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  list: {
    gap: space.sm,
    marginTop: space.sm,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    overflow: "hidden",
  },
  main: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    padding: space.md,
  },
  add: {
    width: 36,
    height: 36,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
  },
  delete: {
    padding: space.md,
  },
  flex: {
    flex: 1,
  },
  empty: {
    alignItems: "center",
    gap: space.sm,
    marginTop: space.sm,
  },
  center: {
    textAlign: "center",
  },
});
