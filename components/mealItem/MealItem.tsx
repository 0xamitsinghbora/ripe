import type { MealItem as MealItemType } from "@/shared/domain";
import { updateMealItemGrams } from "@/lib/db/repositories/mealRepository";
import { hasOilChoice, oilLevelOf } from "@/lib/food/oilLevel";
import OilPill from "../meal/OilPill";
import { Stack, useRouter } from "expo-router";
import {
  ScreenMain,
  ScreenMainScrollView,
  ScreenMainTitle,
} from "../ui/screen/ScreenMain";
import scaleMacrosPer100g from "@/lib/utils/nutrition/scaleMacrosPer100g";
import MealMacros from "../meal/MealMacros";
import SafeArea from "../ui/SafeArea";
import Carousel from "../ui/Carousel";
import MealMicros from "../meal/MealMicros";
import scaleMicrosPer100g from "@/lib/utils/nutrition/scaleMicrosPer100g";
import TextInput from "../ui/TextInput";
import PressableScale from "../ui/PressableScale";
import Surface from "../ui/Surface";
import { FlagIcon, MinusIcon, PlusIcon, ShieldCheckIcon, StarIcon, UsersIcon } from "lucide-react-native";
import Text from "../ui/Text";
import ReportFoodModal from "./ReportFoodModal";
import Button from "../ui/Button";
import { Toast } from "../ui/Toast";
import { useFavouriteFoods } from "@/lib/db/hooks";
import { isFavouriteItem, toggleFavouriteFood } from "@/lib/db/repositories/foodShortcutsRepository";
import { foodUnit, roundAmount, stepGrams, toGrams, toUnitAmount } from "@/shared/food/foodUnits";
import { formatAmountParts } from "@/lib/food/formatAmount";
import useColors from "@/lib/ui/useColors";
import { continuousCurve, minTouch, radius, space } from "@/lib/ui/tokens";
import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import { ScreenFooter, ScreenFooterButton } from "../ui/screen/ScreenFooter";

type Props = {
  mealItemId: string;
  name?: string;
  mealItem?: MealItemType;
  loading: boolean;
};

export default function MealItem({
  mealItemId,
  name,
  mealItem,
  loading,
}: Props) {
  const router = useRouter();
  const { color } = useColors();
  const favourites = useFavouriteFoods();
  const isFavourite = mealItem ? isFavouriteItem(favourites, mealItem) : false;
  const [reporting, setReporting] = useState(false);
  const source = mealItem ? foodSource(mealItem.foodIdentity.source) : null;
  const [grams, setGrams] = useState<number | undefined>(
    Math.round(mealItem?.grams ?? 100)
  );

  useEffect(() => {
    if (mealItem?.grams !== undefined) {
      setGrams(mealItem.grams);
    }
  }, [mealItem?.grams]);

  const unit = foodUnit(mealItem?.name ?? name);
  const amount = toUnitAmount(unit, grams ?? 0);
  const isCount = unit.unit === "piece" || unit.unit === "slice";
  const amountText = String(isCount ? roundAmount(unit.unit, amount) : Math.round(amount));
  // "pcs" / "slices" without the number.
  const unitSuffix = isCount
    ? formatAmountParts({ value: Number(amountText), unit: unit.unit }).replace(amountText, "").trim()
    : unit.unit;
  const lessGrams = stepGrams(unit, grams ?? 0, -1);
  const moreGrams = stepGrams(unit, grams ?? 0, 1);

  const macrosPer100g = mealItem?.macrosPer100g ?? {
    calories: 0,
    protein: 0,
    fat: 0,
    carbs: 0,
  };
  const microsPer100g = mealItem?.microsPer100g ?? {
    score: 0,
    fiber: 0,
    sugar: 0,
    sodium: 0,
  };

  const totalMacros = scaleMacrosPer100g({
    grams: grams ?? 0,
    macrosPer100g,
  });
  const totalMicros = scaleMicrosPer100g({
    grams: grams ?? 0,
    microsPer100g,
  });

  return (
    <ScreenMain edges={[]}>
      <Stack.Screen
        options={{
          title: name ?? "",
          headerRight: mealItem
            ? () => (
                <PressableScale
                  feedback="selection"
                  style={[
                    styles.headerButton,
                    { backgroundColor: color("surface"), borderColor: color("border") },
                  ]}
                  accessibilityRole="button"
                  accessibilityState={{ selected: isFavourite }}
                  accessibilityLabel={isFavourite ? "Remove from favourites" : "Add to favourites"}
                  onPress={() => {
                    // Star it at the portion on screen, not the one it was logged with.
                    const starred = toggleFavouriteFood({ ...mealItem, grams: grams ?? mealItem.grams });
                    Toast.show({
                      text: starred ? `Added ${mealItem.name} to favourites` : "Removed from favourites",
                      variant: "success",
                    });
                  }}
                >
                  <StarIcon
                    size={22}
                    color={isFavourite ? color("warning") : color("text")}
                    fill={isFavourite ? color("warning") : "transparent"}
                  />
                </PressableScale>
              )
            : undefined,
        }}
      />

      <ScreenMainScrollView
        safeAreaProps={{ edges: [] }}
      >
        <SafeArea edges={["left", "right"]} style={styles.safeArea}>
          <ScreenMainTitle title={name} loading={loading} style={styles.title} />
          <Surface padding="lg" style={styles.portionCard}>
            <Text variant="overline" tone="textSecondary">
              Portion
            </Text>
            <View style={styles.stepper}>
              <PressableScale
                accessibilityLabel="Less"
                feedback="selection"
                disabled={loading || lessGrams === null}
                onPress={() => {
                  if (lessGrams !== null) setGrams(lessGrams);
                }}
                style={[
                  styles.stepBtn,
                  { backgroundColor: color("fill"), borderColor: color("border") },
                ]}
              >
                <MinusIcon size={20} color={color("text")} />
              </PressableScale>
              <TextInput
                value={grams === undefined ? "" : amountText}
                onChangeText={(text) => {
                  const numberText = text.replace(/[^0-9.]/g, "");
                  setGrams(numberText === "" ? undefined : toGrams(unit, Number(numberText)));
                }}
                suffix={unitSuffix}
                inputMode="decimal"
                maxLength={4}
                cardStyle={styles.textInputCard}
                style={{ textAlign: "center" }}
              />
              <PressableScale
                accessibilityLabel="More"
                feedback="selection"
                disabled={loading || moreGrams === null}
                onPress={() => {
                  if (moreGrams !== null) setGrams(moreGrams);
                }}
                style={[
                  styles.stepBtn,
                  { backgroundColor: color("fill"), borderColor: color("border") },
                ]}
              >
                <PlusIcon size={20} color={color("text")} />
              </PressableScale>
            </View>
            {mealItem && hasOilChoice(mealItem.name) ? (
              <View style={[styles.oil, { borderTopColor: color("border") }]}>
                <Text variant="overline" tone="textSecondary">
                  Oil / ghee
                </Text>
                <OilPill itemId={mealItem.id} level={oilLevelOf(mealItem)} />
                <Text variant="caption" tone="textSecondary">
                  No photo can see the ghee or oil in a dish. Heavy is restaurant or dhaba style; light is a little tadka.
                </Text>
              </View>
            ) : null}
          </Surface>
        </SafeArea>
        <Carousel showIndicators style={styles.carousel}>
          <MealMacros macros={totalMacros} loading={loading} />
          <MealMicros
            source="mealItem"
            id={mealItemId}
            micros={totalMicros}
            loading={loading}
          />
        </Carousel>
        {mealItem && source ? (
          <SafeArea edges={["left", "right"]} style={styles.sourceBlock}>
            <Surface tone="raised" padding="md" style={styles.sourceCard}>
              <View style={styles.sourceRow}>
                {source.verified ? (
                  <ShieldCheckIcon size={16} color={color("success")} />
                ) : (
                  <UsersIcon size={16} color={color("textSecondary")} />
                )}
                <Text variant="caption" tone="textSecondary" style={styles.flex1}>
                  {source.label}
                </Text>
              </View>
              <Button variant="ghost" size="sm" onPress={() => { setReporting(true); }} style={styles.reportButton}>
                <View style={styles.sourceRow}>
                  <FlagIcon size={16} color={color("textSecondary")} />
                  <Text variant="subhead" tone="textSecondary">
                    Report a problem
                  </Text>
                </View>
              </Button>
            </Surface>
          </SafeArea>
        ) : null}
      </ScreenMainScrollView>
      {mealItem ? (
        <ReportFoodModal
          visible={reporting}
          onClose={() => { setReporting(false); }}
          food={{ identity: mealItem.foodIdentity, name: mealItem.name }}
        />
      ) : null}

      <ScreenFooter shadow={false}>
        <ScreenFooterButton
          onPress={() => {
            if (grams !== undefined) {
              updateMealItemGrams(mealItemId, grams);
            }
            router.dismiss();
          }}
        >
          Done
        </ScreenFooterButton>
      </ScreenFooter>
    </ScreenMain>
  );
}

/**
 * Where a food's numbers come from. Lab tables (IFCT 2017, INDB, USDA FDC)
 * are verified; Open Food Facts is community-entered label data.
 */
function foodSource(source: MealItemType["foodIdentity"]["source"]): { label: string; verified: boolean } | null {
  switch (source) {
    case "ifct":
    case "indb":
      return { label: "Verified: Indian food composition tables (IFCT 2017, ICMR-NIN; INDB)", verified: true };
    case "fdc":
      return { label: "Verified: USDA FoodData Central", verified: true };
    case "off":
      return { label: "Community data from Open Food Facts (product label)", verified: false };
    default:
      return null;
  }
}

const styles = StyleSheet.create({
  portionCard: {
    gap: space.md,
    marginBottom: space.lg,
  },
  oil: {
    gap: space.sm,
    paddingTop: space.md,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  sourceBlock: {
    flex: 0,
    paddingBottom: space["2xl"],
  },
  sourceCard: {
    gap: space.sm,
  },
  sourceRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
  },
  reportButton: {
    alignSelf: "flex-start",
    paddingHorizontal: 0,
  },
  flex1: {
    flex: 1,
  },
  headerButton: {
    width: minTouch,
    height: minTouch,
    borderRadius: radius.full,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: "center",
    justifyContent: "center",
    ...continuousCurve,
  },
  safeArea: {
    flex: 0,
  },
  title: {
    paddingBottom: space.lg,
  },
  stepper: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
  },
  stepBtn: {
    width: minTouch + space.xs,
    height: minTouch + space.xs,
    borderRadius: radius.full,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: "center",
    justifyContent: "center",
    ...continuousCurve,
  },
  textInputCard: {
    flex: 1,
    borderRadius: radius.full,
    paddingVertical: space.sm,
    paddingHorizontal: space.md,
  },
  carousel: {
    paddingBottom: space["2xl"],
  },
});
