import { useLocalSearchParams, useRouter } from "expo-router";
import { Share2Icon } from "lucide-react-native";
import { useState } from "react";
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
import planMealLabel from "@/lib/mealPlan/planMealLabel";
import useCravingSlot from "@/lib/mealPlan/useCravingSlot";
import useRecipeMaker from "@/lib/mealPlan/useRecipeMaker";
import { haptic } from "@/lib/ui/haptics";
import safeGoBack from "@/lib/ui/safeGoBack";
import { space } from "@/lib/ui/tokens";
import { dayRollover } from "@/shared/domain";

const IDEAS = ["Butter chicken", "Pizza", "Pani puri", "Chocolate cake"];
const DEFAULT_KCAL = "450";

/** FD-11: a craving turned into a version that fits, or room made for the real one. */
export default function CravingScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ kcal?: string; day?: string; index?: string }>();
  const { data } = useProfile();
  const slot = useCravingSlot(params);
  const { state, make } = useRecipeMaker(slot.diet);
  const [prompt, setPrompt] = useState("");
  const [kcal, setKcal] = useState(Number(params.kcal) > 0 ? String(params.kcal) : DEFAULT_KCAL);
  const [budget, setBudget] = useState("");

  const targetCalories = positive(kcal);
  const slotName = slot.meal ? planMealLabel(slot.meal, Number(params.index), dayRollover(data)) : undefined;
  const recipe = state.status === "done" ? state.recipe : undefined;
  const offer = recipe ? slot.realThing(recipe, targetCalories ?? Number(DEFAULT_KCAL)) : null;

  const ask = (text: string) => {
    void make({ mode: "craving", prompt: text.trim(), targetCalories, maxBudgetInr: positive(budget) });
  };

  const toast = (text: string, undo?: () => void) => {
    haptic.success();
    Toast.show({ text, variant: "success", ...(undo ? { action: { label: "Undo", onPress: undo } } : {}) });
  };

  return (
    <ScreenMain edges={[]}>
      <ScreenMainScrollView safeAreaProps={{ edges: ["left", "right", "bottom"], style: styles.content }}>
        <View style={styles.group}>
          <PromptField
            value={prompt}
            onChange={setPrompt}
            onSend={() => {
              ask(prompt);
            }}
            label="What you're craving"
            sendLabel="Find a version that fits"
            placeholder="Butter chicken"
            disabled={state.status === "loading"}
          />
          {state.status === "idle" ? (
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
          <View style={styles.limits}>
            <TextInput label="Calories" suffix="kcal" value={kcal} onChangeText={setKcal} keyboardType="number-pad" maxLength={4} containerStyle={styles.limit} />
            <TextInput label="Most to spend, ₹" placeholder="Any" value={budget} onChangeText={setBudget} keyboardType="number-pad" maxLength={5} containerStyle={styles.limit} />
          </View>
          {state.status === "idle" ? (
            <Text variant="subhead" weight="500" tone="textSecondary">
              You get a version that fits your day and your diet. If you&apos;d rather have the real one, we make room for it.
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
            realThingNote={offer?.note}
            onSwap={() => {
              const undo = slot.swapIn(recipe);
              if (!undo) return;
              toast(`${slotName ?? "Meal"} swapped`, undo);
              safeGoBack(router, "/app/(tabs)/diet");
            }}
            onSave={() => {
              saveCatalogRecipe(recipe);
              trackEvent("recipe_saved", { source: recipe.source });
              toast("Saved to your recipes");
            }}
            onRealThing={() => {
              if (offer) toast(offer.trims.length > 0 ? "Room made for it" : "Enjoy it", slot.makeRoom(offer));
            }}
          />
        ) : null}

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
  limits: { flexDirection: "row", gap: space.sm },
  limit: { flex: 1, minWidth: 0 },
});
