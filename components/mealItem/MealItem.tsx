import { Stack, useRouter } from "expo-router";
import { DropletIcon, EllipsisIcon, FlagIcon, StarIcon } from "lucide-react-native";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import KeyboardFill from "@/components/ui/KeyboardFill";
import OilPill from "@/components/meal/OilPill";
import { mealSlot } from "@/components/meal/mealSlot";
import MacroCard from "@/components/nutrition/MacroCard";
import Button from "@/components/ui/Button";
import IconTile from "@/components/ui/IconTile";
import ListRow from "@/components/ui/ListRow";
import ListSection from "@/components/ui/ListSection";
import Popover from "@/components/ui/Popover";
import PressableScale from "@/components/ui/PressableScale";
import SegmentedControl from "@/components/ui/SegmentedControl";
import Stepper from "@/components/ui/Stepper";
import StackRow from "@/components/ui/StackRow";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import TextInput from "@/components/ui/TextInput";
import { Toast } from "@/components/ui/Toast";
import { ScreenFooter } from "@/components/ui/screen/ScreenFooter";
import { ScreenMain, ScreenMainScrollView } from "@/components/ui/screen/ScreenMain";
import { useFavouriteFoods, useMeal, useProfile } from "@/lib/db/hooks";
import { isFavouriteItem, toggleFavouriteFood } from "@/lib/db/repositories/foodShortcutsRepository";
import { removeMealItem, updateMealItemGrams } from "@/lib/db/repositories/mealRepository";
import { formatAmount } from "@/lib/food/formatAmount";
import { hasOilChoice, oilLevelOf } from "@/lib/food/oilLevel";
import { getPortionSize, setPortionSize } from "@/lib/db/repositories/portionRepository";
import { mealTypeLabel } from "@/lib/meal/mealTypes";
import { handyMeasures, PORTION_SIZE_LABELS, sizedFood, sizeOf, sizeOptions, type PortionSize } from "@/lib/meal/portions";
import { haptic } from "@/lib/ui/haptics";
import safeGoBack from "@/lib/ui/safeGoBack";
import { minTouch, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import scaleMacrosPer100g from "@/lib/utils/nutrition/scaleMacrosPer100g";
import { dayRollover, type MealItem as MealItemType } from "@/shared/domain";
import { foodUnit, stepGrams } from "@/shared/food/foodUnits";
import { formatInteger, parseLocaleFloat } from "@/shared/math";
import HandyMeasures from "./HandyMeasures";
import PortionSizePicker from "./PortionSizePicker";
import ReportFoodModal from "./ReportFoodModal";

const GRAMS = "Grams";
/** Grams one tap of − or + moves by, when the amount is set by weight. */
const GRAM_STEP = 10;
const MAX_GRAMS = 5000;
const UNIT_LABELS = { piece: "Pieces", slice: "Slices", ml: "Millilitres", g: GRAMS } as const;

/** TD-14: one food of a meal. Its amount, what that comes to, and the way out of the meal. */
export default function MealItem({ item }: { item: MealItemType }) {
  const router = useRouter();
  const { color } = useColors();
  const rollover = dayRollover(useProfile().data);
  const meal = useMeal(item.mealId);
  const favourites = useFavouriteFoods();
  const isFavourite = isFavouriteItem(favourites, item);
  const [isReporting, setIsReporting] = useState(false);
  const [grams, setGrams] = useState(Math.round(item.grams));
  /** What is typed in the weight field, until it's left. */
  const [typed, setTyped] = useState<string>();

  const unit = foodUnit(item.name);
  const ownUnit = UNIT_LABELS[unit.unit];
  const [unitLabel, setUnitLabel] = useState<string>(ownUnit);
  const byWeight = unitLabel === GRAMS;
  // Rotis and parathas are picked by size, then counted.
  const sized = sizedFood(item.name);
  const sizes = sized ? sizeOptions(item.name) : [];
  const [size, setSize] = useState<PortionSize>(() =>
    sized ? sizeOf(item.name, item.grams, getPortionSize(sized.key)).size : "medium",
  );
  const onePiece = sizes.find((s) => s.size === size)?.grams;
  const count = onePiece ? Math.max(1, Math.round(grams / onePiece)) : undefined;
  const bySize = sized !== null && onePiece !== undefined && count !== undefined && !byWeight;
  const measures = handyMeasures(item.name);
  const less = byWeight ? (grams > GRAM_STEP ? grams - GRAM_STEP : null) : stepGrams(unit, grams, -1);
  const more = byWeight ? (grams < MAX_GRAMS ? grams + GRAM_STEP : null) : stepGrams(unit, grams, 1);
  const change = (next: number) => {
    setTyped(undefined);
    setGrams(next);
  };

  const pickSize = (next: PortionSize) => {
    const grown = sizes.find((s) => s.size === next);
    if (!sized || !grown) return;
    setSize(next);
    change((count ?? 1) * grown.grams);
  };

  const macros = scaleMacrosPer100g({ grams, macrosPer100g: item.macrosPer100g });
  const slot = mealTypeLabel(meal?.mealType ?? "snack", rollover).toLowerCase();
  const { family, icon } = mealSlot(meal?.mealType);
  const source = foodSource(item.foodIdentity.source);

  const save = () => {
    if (grams !== Math.round(item.grams)) updateMealItemGrams(item.id, grams);
    if (sized && bySize) setPortionSize(sized.key, size);
    safeGoBack(router);
  };

  const remove = () => {
    const undo = removeMealItem(item.id);
    if (!undo) return;
    haptic.warning();
    Toast.show({ text: `${item.name} removed`, action: { label: "Undo", onPress: undo } });
  };

  const headerRight = () => (
    <View style={styles.header}>
      <PressableScale
        feedback="selection"
        accessibilityRole="button"
        accessibilityState={{ selected: isFavourite }}
        accessibilityLabel={isFavourite ? "Remove from favourites" : "Add to favourites"}
        onPress={() => {
          // Star it at the portion on screen, not the one it was logged with.
          const starred = toggleFavouriteFood({ ...item, grams });
          Toast.show({ text: starred ? "Added to favourites" : "Removed from favourites", variant: "success" });
        }}
        style={styles.headerButton}
      >
        <StarIcon size={20} color={color("text")} fill={isFavourite ? color("text") : "transparent"} />
      </PressableScale>
      <Popover
        width={210}
        trigger={
          <PressableScale accessibilityRole="button" accessibilityLabel="More options" style={styles.headerButton}>
            <EllipsisIcon size={20} color={color("text")} />
          </PressableScale>
        }
        options={[
          {
            Icon: FlagIcon,
            text: "Report this food",
            onPress: () => {
              setIsReporting(true);
            },
          },
        ]}
      />
    </View>
  );

  return (
    <ScreenMain edges={[]}>
      <Stack.Screen options={{ title: `In ${slot}`, headerRight }} />
      <KeyboardFill>
        <ScreenMainScrollView safeAreaProps={{ edges: ["left", "right"] }}>
          <View style={styles.stack}>
            <View style={styles.top}>
              <IconTile family={family} icon={icon} size={60} />
              <View style={styles.grow}>
                <Text variant="headline">{item.name}</Text>
                <Text variant="title1" weight="800" numeric>
                  {`${formatInteger(macros.calories)} kcal`}
                </Text>
              </View>
            </View>

            {sized && bySize ? (
              <PortionSizePicker
                food={sized}
                options={sizes}
                kcalPer100g={item.macrosPer100g.calories}
                size={size}
                onChange={pickSize}
              />
            ) : null}

            <Surface padding="lg" style={styles.card}>
              <View style={styles.amount}>
                <Text weight="700">{bySize ? "How many?" : "Amount"}</Text>
                <Stepper
                  value={grams}
                  label={byWeight ? `${grams} g` : bySize ? String(count) : formatAmount(item.name, grams)}
                  min={(bySize ? count <= 1 : less === null) ? grams : undefined}
                  max={more === null ? grams : undefined}
                  accessibilityLabel={`${item.name} amount`}
                  onDecrement={() => {
                    if (bySize) change((count - 1) * onePiece);
                    else if (less !== null) change(less);
                  }}
                  onIncrement={() => {
                    if (bySize) change((count + 1) * onePiece);
                    else if (more !== null) change(more);
                  }}
                />
              </View>
              {ownUnit === GRAMS ? null : (
                <SegmentedControl options={[ownUnit, GRAMS]} selectedOption={unitLabel} onChange={setUnitLabel} />
              )}
              {byWeight ? (
                <TextInput
                  label="Exact weight"
                  value={typed ?? String(grams)}
                  onChangeText={(text) => {
                    setTyped(text);
                    const value = parseLocaleFloat(text);
                    if (Number.isFinite(value) && value > 0) setGrams(Math.min(MAX_GRAMS, Math.round(value)));
                  }}
                  onBlur={() => {
                    setTyped(undefined);
                  }}
                  suffix="g"
                  inputMode="decimal"
                  maxLength={6}
                />
              ) : (
                <Text variant="caption" tone="textSecondary" numeric>
                  {sized && bySize
                    ? `${count} ${PORTION_SIZE_LABELS[size].toLowerCase()} ${count === 1 ? sized.key : sized.plural} · about ${grams} g`
                    : `That's about ${grams} g`}
                </Text>
              )}
            </Surface>

            {measures.length > 0 ? <HandyMeasures measures={measures} onPick={change} /> : null}

            {hasOilChoice(item.name) ? (
              <Surface padding="lg" style={styles.card}>
                <View style={styles.oilTitle}>
                  <DropletIcon size={16} color={color("textSecondary")} />
                  <Text weight="700">Oil or ghee</Text>
                </View>
                <OilPill itemId={item.id} level={oilLevelOf(item)} />
                <Text variant="caption" tone="textSecondary">
                  {"A photo can't see this. Heavy is restaurant style; light is a little tadka."}
                </Text>
              </Surface>
            ) : null}

            <StackRow>
              <MacroCard family="protein" label="Protein" value={macros.protein} />
              <MacroCard family="carbs" label="Carbs" value={macros.carbs} />
              <MacroCard family="fat" label="Fat" value={macros.fat} />
            </StackRow>

            <ListSection footer={source ?? undefined}>
              <ListRow
                title="All nutrients"
                subtitle="Fibre, salt, vitamins"
                onPress={() => {
                  router.push({ pathname: "/app/(mealItem)/mealItemNutrients", params: { mealItemId: item.id } });
                }}
              />
            </ListSection>
          </View>
        </ScreenMainScrollView>

        <ScreenFooter shadow={false}>
          <View style={[styles.grow, styles.actions]}>
            <Button size="lg" onPress={save}>
              Save
            </Button>
            <Button variant="text" onPress={remove}>
              {`Remove from ${slot}`}
            </Button>
          </View>
        </ScreenFooter>
      </KeyboardFill>
      <ReportFoodModal
        visible={isReporting}
        onClose={() => {
          setIsReporting(false);
        }}
        food={{ identity: item.foodIdentity, name: item.name }}
      />
    </ScreenMain>
  );
}

/** Where a food's numbers come from, or null for a food typed in by hand. */
function foodSource(source: MealItemType["foodIdentity"]["source"]): string | null {
  switch (source) {
    case "ifct":
    case "indb":
      return "Numbers from the Indian food composition tables (IFCT 2017, INDB).";
    case "fdc":
      return "Numbers from USDA FoodData Central.";
    case "off":
      return "Numbers from the pack, added by people on Open Food Facts.";
    default:
      return null;
  }
}

const styles = StyleSheet.create({
  grow: { flex: 1, minWidth: 0 },
  header: { flexDirection: "row" },
  headerButton: { width: minTouch, height: minTouch, alignItems: "center", justifyContent: "center" },
  stack: { gap: 14 },
  top: { flexDirection: "row", alignItems: "center", gap: space.lg },
  card: { gap: space.md },
  amount: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: space.md },
  oilTitle: { flexDirection: "row", alignItems: "center", gap: space.sm },
  actions: { gap: space.xs },
});
