import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { Share2Icon } from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import { Keyboard, StyleSheet, View } from "react-native";
import CravingResult from "@/components/mealPlan/recipe/CravingResult";
import PromptField from "@/components/mealPlan/recipe/PromptField";
import RecipeMakerStatus from "@/components/mealPlan/recipe/RecipeMakerStatus";
import Chip from "@/components/ui/Chip";
import ListSection from "@/components/ui/ListSection";
import { ScreenMain, ScreenMainScrollView } from "@/components/ui/screen/ScreenMain";
import Text from "@/components/ui/Text";
import TextInput from "@/components/ui/TextInput";
import TileRow from "@/components/ui/TileRow";
import { Toast } from "@/components/ui/Toast";
import { trackEvent } from "@/lib/analytics";
import { useProfile } from "@/lib/db/hooks";
import { saveCatalogRecipe } from "@/lib/db/repositories/recipeRepository";
import { dishExample } from "@/lib/mealPlan/ownDish";
import planMealLabel from "@/lib/mealPlan/planMealLabel";
import useCravingSlot from "@/lib/mealPlan/useCravingSlot";
import useRecipeMaker from "@/lib/mealPlan/useRecipeMaker";
import { haptic } from "@/lib/ui/haptics";
import safeGoBack from "@/lib/ui/safeGoBack";
import { space } from "@/lib/ui/tokens";
import { dayRollover } from "@/shared/domain";

const IDEAS = ["Butter chicken", "Pizza", "Pani puri", "Chocolate cake"];

/**
 * FD-11: a dish the user would rather have, written as a recipe with its
 * calories worked out. Opened from a planned meal (`day`, `index`, and the
 * `prompt` typed in the swap sheet) it goes into that meal; opened alone it
 * is a craving, with room made for the real one.
 */
export default function CravingScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ day?: string; index?: string; prompt?: string }>();
  const { data } = useProfile();
  const slot = useCravingSlot(params);
  const { state, make } = useRecipeMaker(slot.diet);
  const [prompt, setPrompt] = useState(params.prompt?.trim() ?? "");
  const [budget, setBudget] = useState("");

  const mealType = slot.meal?.mealType;
  const slotName = slot.meal ? planMealLabel(slot.meal, Number(params.index), dayRollover(data)) : undefined;
  const recipe = state.status === "done" ? state.recipe : undefined;
  const offer = recipe?.nutrition ? slot.realThing(recipe, recipe.nutrition.calories) : null;

  const ask = (text: string) => {
    void make({ mode: "craving", prompt: text.trim(), mealType, maxBudgetInr: slotName ? undefined : positive(budget) });
  };

  // A dish typed in the swap sheet is asked for at once, once.
  const asked = useRef(false);
  const typed = params.prompt?.trim();
  useEffect(() => {
    if (asked.current || !typed) return;
    asked.current = true;
    void make({ mode: "craving", prompt: typed, mealType });
  }, [typed, mealType, make]);

  const toast = (text: string, undo?: () => void) => {
    haptic.success();
    Toast.show({ text, variant: "success", ...(undo ? { action: { label: "Undo", onPress: undo } } : {}) });
  };

  return (
    <ScreenMain edges={[]}>
      <Stack.Screen options={{ title: slotName ? `Your own ${slotName.toLowerCase()}` : "Craving" }} />
      <ScreenMainScrollView safeAreaProps={{ edges: ["left", "right", "bottom"], style: styles.content }}>
        <View style={styles.group}>
          <PromptField
            value={prompt}
            onChange={setPrompt}
            onSend={() => {
              ask(prompt);
            }}
            label={slotName ? `What you'd rather have for ${slotName.toLowerCase()}` : "What you're craving"}
            sendLabel={slotName ? "Get the recipe" : "Find a version that fits"}
            placeholder={dishExample(slot.meal?.mealType)}
            disabled={state.status === "loading"}
          />
          {state.status === "idle" && !slotName ? (
            <View style={styles.chips}>
              {IDEAS.map((idea) => (
                <Chip
                  key={idea}
                  label={idea}
                  onPress={() => {
                    Keyboard.dismiss();
                    setPrompt(idea);
                    ask(idea);
                  }}
                />
              ))}
            </View>
          ) : null}
          {slotName ? null : (
            <TextInput label="Most to spend, ₹" placeholder="Any" value={budget} onChangeText={setBudget} keyboardType="number-pad" maxLength={5} />
          )}
          {state.status === "idle" ? (
            <Text variant="subhead" weight="500" tone="textSecondary">
              {slotName
                ? "Type the dish. We write the recipe and work out its calories and protein."
                : "You get a recipe with its calories worked out. If you'd rather have the real one, we make room for it."}
            </Text>
          ) : null}
        </View>

        <RecipeMakerStatus
          state={state}
          onRetry={() => {
            ask(prompt);
          }}
        />

        {recipe ? (
          <CravingResult
            key={recipe.id}
            recipe={recipe}
            slot={slotName}
            plannedCalories={slot.meal?.totalCalories}
            realThingNote={offer?.note}
            onSwap={() => {
              const undo = slot.swapIn(recipe);
              if (!undo) return;
              toast(`${slotName ?? "Meal"} swapped`, undo);
              safeGoBack(router, "/app/(tabs)/diet");
            }}
            onSave={() => {
              if (!saveCatalogRecipe(recipe)) return;
              trackEvent("recipe_saved", { source: recipe.source });
              toast("Saved to your recipes");
            }}
            onRealThing={() => {
              if (offer) toast(offer.trims.length > 0 ? "Room made for it" : "Enjoy it", slot.makeRoom(offer));
            }}
          />
        ) : null}

        {slotName ? null : (
          <ListSection title="Have a recipe already?">
            <TileRow
              family="neutral"
              icon={Share2Icon}
              title="Paste a link or caption"
              subtitle="From Instagram, YouTube or a blog"
              onPress={() => {
                router.push("/app/(mealPlan)/import");
              }}
            />
          </ListSection>
        )}
      </ScreenMainScrollView>
    </ScreenMain>
  );
}

/** A typed number, or undefined when it's empty or zero. */
function positive(text: string): number | undefined {
  const value = Math.round(Number(text));
  return value > 0 ? value : undefined;
}

const styles = StyleSheet.create({
  content: { paddingTop: space.sm, gap: space["2xl"] },
  group: { gap: space.md },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
});
