import { useRouter } from "expo-router";
import { CheckIcon } from "lucide-react-native";
import { useEffect, useState } from "react";
import { Keyboard, StyleSheet, View } from "react-native";
import CatalogRecipeBody from "@/components/mealPlan/recipe/CatalogRecipeBody";
import PromptField from "@/components/mealPlan/recipe/PromptField";
import RecipeMakerStatus from "@/components/mealPlan/recipe/RecipeMakerStatus";
import Button from "@/components/ui/Button";
import { ScreenMain, ScreenMainScrollView } from "@/components/ui/screen/ScreenMain";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import TextInput from "@/components/ui/TextInput";
import { Toast } from "@/components/ui/Toast";
import { trackEvent } from "@/lib/analytics";
import { saveCatalogRecipe } from "@/lib/db/repositories/recipeRepository";
import type { CatalogRecipe } from "@/lib/mealPlan/catalogMeal";
import { readCopiedLink } from "@/lib/mealPlan/copiedLink";
import { recipeLink } from "@/lib/mealPlan/recipeLink";
import useRecipeMaker from "@/lib/mealPlan/useRecipeMaker";
import { haptic } from "@/lib/ui/haptics";
import safeGoBack from "@/lib/ui/safeGoBack";
import { space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";

/** FD-12: a recipe from a link or a pasted caption, checked before it's saved. */
export default function ImportRecipeScreen() {
  const router = useRouter();
  const { state, make } = useRecipeMaker();
  const [link, setLink] = useState("");
  const [caption, setCaption] = useState("");
  const [wantsCaption, setWantsCaption] = useState(false);
  const isLoading = state.status === "loading";
  const isUnreadable = state.status === "error" && state.reason === "unreadable";
  const showsCaption = wantsCaption || isUnreadable;
  const recipe = state.status === "done" ? state.recipe : undefined;

  // A link copied just before coming here is filled in, never sent: the user presses the button.
  useEffect(() => {
    let isOpen = true;
    void readCopiedLink().then((copied) => {
      if (isOpen && copied) setLink((typed) => (typed === "" ? copied : typed));
    });
    return () => {
      isOpen = false;
    };
  }, []);

  const readLink = () => {
    const url = recipeLink(link);
    if (url) void make({ mode: "import", url });
    else Toast.show({ text: "Paste a full link, like https://example.com/rajma.", variant: "error" });
  };
  const readCaption = () => {
    Keyboard.dismiss();
    void make({ mode: "import", url: recipeLink(link) ?? undefined, rawText: caption.trim() });
  };

  const save = (found: CatalogRecipe) => {
    if (!saveCatalogRecipe(found)) {
      Toast.show({ text: "Couldn't work out this recipe's calories, so it wasn't saved.", variant: "error" });
      return;
    }
    trackEvent("recipe_saved", { source: found.source });
    haptic.success();
    Toast.show({ text: "Saved to your recipes", variant: "success" });
    safeGoBack(router, "/app/(tabs)/diet");
  };

  return (
    <ScreenMain edges={["bottom"]} style={styles.screen}>
      <ScreenMainScrollView hasStickyFooter safeAreaProps={{ edges: ["left", "right"], style: styles.content }}>
        <View style={styles.group}>
          <PromptField
            value={link}
            onChange={setLink}
            onSend={readLink}
            label="Recipe link"
            sendLabel="Read the link"
            placeholder="Paste a link"
            disabled={isLoading}
            isLink
          />
          {showsCaption ? (
            <>
              <TextInput
                multiline
                value={caption}
                onChangeText={setCaption}
                label="Caption or ingredients"
                placeholder="2 cups rajma, 1 onion, 2 tomatoes…"
                textAlignVertical="top"
                style={styles.caption}
              />
              <Button variant="secondary" disabled={isLoading || caption.trim() === ""} onPress={readCaption}>
                Read the caption
              </Button>
            </>
          ) : recipe ? null : (
            <Button
              variant="text"
              size="sm"
              onPress={() => {
                setWantsCaption(true);
              }}
            >
              Paste the caption instead
            </Button>
          )}
        </View>

        <RecipeMakerStatus
          state={state}
          onRetry={() => {
            if (caption.trim()) readCaption();
            else readLink();
          }}
        />

        {recipe ? <Found recipe={recipe} /> : null}
      </ScreenMainScrollView>
      {recipe ? (
        <View style={styles.footer}>
          <Button
            size="lg"
            onPress={() => {
              save(recipe);
            }}
          >
            Save recipe
          </Button>
        </View>
      ) : null}
    </ScreenMain>
  );
}

function Found({ recipe }: { recipe: CatalogRecipe }) {
  const { color } = useColors();
  const { nutrition } = recipe;
  return (
    <>
      <View style={styles.found}>
        <View style={styles.foundLabel}>
          <CheckIcon size={14} strokeWidth={3} color={color("textSecondary")} />
          <Text variant="overline" tone="textSecondary">
            Found
          </Text>
        </View>
        <Text variant="title2" weight="800" accessibilityRole="header">
          {recipe.name}
        </Text>
        <Text variant="subhead" weight="500" tone="textSecondary">
          Check the amounts. Captions are often vague.
        </Text>
      </View>
      {nutrition ? (
        <Surface style={styles.serving}>
          <Text variant="subhead" weight="600" tone="textSecondary">
            Per serving
          </Text>
          <Text weight="800" numeric>
            {`${Math.round(nutrition.calories)} kcal · ${Math.round(nutrition.macros.protein)} g protein`}
          </Text>
        </Surface>
      ) : null}
      <CatalogRecipeBody recipe={recipe} />
    </>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, paddingHorizontal: 0 },
  content: { paddingTop: space.sm, gap: space["2xl"] },
  group: { gap: space.md },
  // Short enough that its button stays above the keyboard.
  caption: { minHeight: 72 },
  found: { gap: space.xs, paddingHorizontal: space.xs },
  foundLabel: { flexDirection: "row", alignItems: "center", gap: space.xs },
  serving: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: space.sm },
  footer: { paddingHorizontal: space.lg, paddingTop: space.sm, paddingBottom: space.md },
});
