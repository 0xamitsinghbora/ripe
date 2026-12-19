import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { useKeyboardState } from "react-native-keyboard-controller";
import MealWhenSheet from "@/components/meal/MealWhenSheet";
import NumbersForm from "@/components/meal/NumbersForm";
import QuickPickList from "@/components/meal/QuickPickList";
import RequestFoodModal from "@/components/meal/RequestFoodModal";
import Button from "@/components/ui/Button";
import KeyboardFill from "@/components/ui/KeyboardFill";
import SearchField from "@/components/ui/SearchField";
import SegmentedControl from "@/components/ui/SegmentedControl";
import Text from "@/components/ui/Text";
import { Toast } from "@/components/ui/Toast";
import { ScreenFooter } from "@/components/ui/screen/ScreenFooter";
import { ScreenMain, ScreenMainScrollView } from "@/components/ui/screen/ScreenMain";
import useCaptureSend from "@/lib/capture/useCaptureSend";
import { useProfile } from "@/lib/db/hooks";
import { logFoods, removeFavouriteFood } from "@/lib/db/repositories/foodShortcutsRepository";
import { moveMeal } from "@/lib/db/repositories/mealRepository";
import { countRecipeLogged, deleteRecipe, logRecipe } from "@/lib/db/repositories/recipeRepository";
import { logManualMeal } from "@/lib/meal/logManualMeal";
import { currentSlot, showMealLogged } from "@/lib/meal/mealLogged";
import { EMPTY_NUMBERS, hasMealNumbers, typedNumber } from "@/lib/meal/mealNumbers";
import { MEAL_TYPE_OPTIONS, mealTypeLabel } from "@/lib/meal/mealTypes";
import { basketLabel, basketName, type QuickPick } from "@/lib/meal/quickPicks";
import useQuickPicks from "@/lib/meal/useQuickPicks";
import { space } from "@/lib/ui/tokens";
import { formatTime } from "@/lib/units/temporal";
import logError from "@/lib/utils/logError";
import { dayRollover } from "@/shared/domain";

const TABS = ["All", "Mine", "Favourites", "Numbers"] as const;
type Tab = (typeof TABS)[number];
/** Links from widgets and reminders open a tab by its old mode name. */
const TAB_OF_MODE: Record<string, Tab> = { saved: "Mine", nutrition: "Numbers" };

/** TD-10: tick foods into a basket, or type the numbers, and log it once. */
export default function ManualMealScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ mode?: string; slot?: string }>();
  const rollover = dayRollover(useProfile().data);
  const [tab, setTab] = useState<Tab>(() => TAB_OF_MODE[params.mode ?? ""] ?? "All");
  const [query, setQuery] = useState("");
  const [basket, setBasket] = useState<QuickPick[]>([]);
  const [numbers, setNumbers] = useState(EMPTY_NUMBERS);
  const [when, setWhen] = useState(() => ({
    mealType: MEAL_TYPE_OPTIONS.find((option) => option.value === params.slot)?.value ?? currentSlot(),
    createdAt: Date.now(),
  }));
  /** Only a time the user set is kept; otherwise it's eaten when it's logged. */
  const [hasSetTime, setHasSetTime] = useState(false);
  const [isMoving, setIsMoving] = useState(false);
  const [isRequesting, setIsRequesting] = useState(false);
  /** The foods need the room while typing. */
  const isTyping = useKeyboardState((state) => state.isVisible);
  const picks = useQuickPicks(query);
  const { logMeal, sending } = useCaptureSend();
  const slotLabel = mealTypeLabel(when.mealType, rollover);
  const slot = slotLabel.toLowerCase();
  const typed = query.trim();
  const isNumbers = tab === "Numbers";
  const isReady = isNumbers ? hasMealNumbers(numbers) : basket.length > 0;

  /** Back to Today with the toast every way of logging ends in. */
  const add = () => {
    if (!isReady) {
      Toast.show({ text: isNumbers ? "Type the calories first" : "Pick at least one food" });
      return;
    }
    try {
      const mealId = isNumbers ? logNumbers() : logBasket();
      if (hasSetTime) moveMeal(mealId, when);
      router.dismissTo("/app");
      showMealLogged(mealId, when.mealType);
    } catch (error) {
      logError("Add by hand failed", error);
      Toast.show({ text: "Couldn't add that. Please try again.", variant: "error" });
    }
  };

  const logBasket = () => {
    const [first] = basket;
    if (basket.length === 1 && first.recipeId) return logRecipe(first.recipeId, when.mealType);
    for (const pick of basket) if (pick.recipeId) countRecipeLogged(pick.recipeId);
    return logFoods(basketName(basket), basket.flatMap((pick) => pick.items), when.mealType);
  };

  const logNumbers = () =>
    logManualMeal({
      mealType: when.mealType,
      name: numbers.name.trim() || "Quick add",
      calories: typedNumber(numbers.calories),
      protein: typedNumber(numbers.protein),
      carbs: typedNumber(numbers.carbs),
      fat: typedNumber(numbers.fat),
      fiber: typedNumber(numbers.fiber),
      sugar: typedNumber(numbers.sugar),
      sodium: typedNumber(numbers.sodium),
    });

  const describe = async () => {
    if (await logMeal(typed, when.mealType)) router.dismissTo("/app");
  };

  const undoable = (text: string, undo: (() => void) | null) => {
    if (undo) Toast.show({ text, action: { label: "Undo", onPress: undo } });
  };

  const list = {
    picked: new Set(basket.map((pick) => pick.id)),
    onToggle: (pick: QuickPick) => {
      setBasket((now) => (now.some((p) => p.id === pick.id) ? now.filter((p) => p.id !== pick.id) : [...now, pick]));
    },
  };
  const shown = {
    All: picks.yours.length + picks.foods.length,
    Mine: picks.saved.length + picks.yesterday.length + picks.frequent.length,
    Favourites: picks.favourites.length,
    Numbers: 1,
  }[tab];

  return (
    <ScreenMain edges={[]}>
      <Stack.Screen options={{ title: `Add to ${slot}` }} />
      <KeyboardFill>
        <ScreenMainScrollView safeAreaProps={{ edges: ["left", "right"] }}>
          <View style={styles.stack}>
            {isNumbers ? null : <SearchField value={query} onChange={setQuery} placeholder="Search foods" />}
            {isTyping && !isNumbers ? null : (
              <SegmentedControl
                options={[...TABS]}
                selectedOption={tab}
                onChange={(next) => {
                  setTab(next as Tab);
                }}
              />
            )}
            {tab === "All" ? (
              <>
                <QuickPickList title="Yours" picks={picks.yours} {...list} />
                <QuickPickList title={typed ? "Foods" : "Common foods"} picks={picks.foods} {...list} />
              </>
            ) : null}
            {tab === "Mine" ? (
              <>
                <QuickPickList
                  title="Saved meals"
                  picks={picks.saved}
                  {...list}
                  remove={{
                    label: "Delete saved meal",
                    onPress: (pick) => {
                      if (pick.recipeId) undoable(`${pick.name} deleted`, deleteRecipe(pick.recipeId));
                    },
                  }}
                />
                <QuickPickList title="Yesterday" picks={picks.yesterday} {...list} />
                <QuickPickList title="You log these often" picks={picks.frequent} {...list} />
              </>
            ) : null}
            {tab === "Favourites" ? (
              <QuickPickList
                title="Favourites"
                picks={picks.favourites}
                {...list}
                remove={{
                  label: "Remove from favourites",
                  onPress: (pick) => {
                    undoable(`${pick.name} removed`, removeFavouriteFood(pick.favouriteId));
                  },
                }}
              />
            ) : null}
            {isNumbers ? <NumbersForm value={numbers} onChange={setNumbers} /> : null}
            {shown === 0 ? (
              <View style={styles.empty}>
                <Text tone="textSecondary" style={styles.center}>
                  {typed
                    ? `No match for "${typed}".`
                    : tab === "Mine"
                      ? "Meals you save and foods you log often show up here. To save one, open a meal and choose Save as usual meal."
                      : "Open a food you logged and tap the star to keep it here."}
                </Text>
                {typed ? (
                  <>
                    <Button variant="text" disabled={sending} onPress={() => void describe()}>
                      {sending ? "Looking it up…" : "Describe it instead"}
                    </Button>
                    <Button
                      variant="text"
                      onPress={() => {
                        setIsRequesting(true);
                      }}
                    >
                      Ask us to add it
                    </Button>
                  </>
                ) : null}
              </View>
            ) : null}
          </View>
        </ScreenMainScrollView>

        {isTyping && !isReady ? null : (
          <ScreenFooter shadow={false}>
            <View style={styles.grow}>
              {isTyping ? null : (
                <Button
                  variant="text"
                  size="sm"
                  onPress={() => {
                    setIsMoving(true);
                  }}
                >
                  {`${slotLabel}, ${hasSetTime ? formatTime(when.createdAt) : "now"} · Change`}
                </Button>
              )}
              <Button size="lg" variant={isReady ? "primary" : "secondary"} onPress={add}>
                {isNumbers ? `Add to ${slot}` : basketLabel(basket)}
              </Button>
            </View>
          </ScreenFooter>
        )}
      </KeyboardFill>
      <MealWhenSheet
        visible={isMoving}
        when={when}
        onClose={() => {
          setIsMoving(false);
        }}
        onSave={(next) => {
          if (next.createdAt !== when.createdAt) setHasSetTime(true);
          setWhen(next);
          setIsMoving(false);
        }}
      />
      <RequestFoodModal
        visible={isRequesting}
        onClose={() => {
          setIsRequesting(false);
        }}
      />
    </ScreenMain>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1 },
  stack: { gap: 14 },
  empty: { alignItems: "center", gap: space.xs, paddingVertical: space["2xl"] },
  center: { textAlign: "center" },
});
