import type { MealItem as MealItemType } from "@/lib/db/types";
import { updateMealItemGrams } from "@/lib/db/repositories/mealRepository";
import { useRouter } from "expo-router";
import {
  ScreenMain,
  ScreenMainScrollView,
  ScreenMainTitle,
} from "../ui/screen/ScreenMain";
import {
  ScreenHeader,
  ScreenHeaderBackButton,
  ScreenHeaderTitle,
} from "../ui/screen/ScreenHeader";
import useScrollY from "@/lib/hooks/reanimated/useScrollY";
import scaleMacrosPer100g from "@/lib/utils/nutrition/scaleMacrosPer100g";
import MealMacros from "../meal/MealMacros";
import SafeArea from "../ui/SafeArea";
import Carousel from "../ui/Carousel";
import MealMicros from "../meal/MealMicros";
import scaleMicrosPer100g from "@/lib/utils/nutrition/scaleMicrosPer100g";
import TextInput from "../ui/TextInput";
import PressableScale from "../ui/PressableScale";
import { MinusIcon, PlusIcon, StarIcon } from "lucide-react-native";
import Button from "../ui/Button";
import { Toast } from "../ui/Toast";
import { useFavouriteFoods } from "@/lib/db/hooks";
import { isFavouriteItem, toggleFavouriteFood } from "@/lib/db/repositories/foodShortcutsRepository";
import { haptic } from "@/lib/ui/haptics";
import { useTranslation } from "@/lib/i18n";
import { foodUnit, roundAmount, stepGrams, toGrams, toUnitAmount } from "@/lib/food/foodUnits";
import { formatAmountParts } from "@/lib/food/formatAmount";
import useColors from "@/lib/ui/useColors";
import { radius, space } from "@/lib/ui/tokens";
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
  const { scrollY, onScroll } = useScrollY();
  const router = useRouter();
  const { color } = useColors();
  const { t } = useTranslation();
  const favourites = useFavouriteFoods();
  const isFavourite = mealItem ? isFavouriteItem(favourites, mealItem) : false;
  const [grams, setGrams] = useState<number | undefined>(
    Math.round(mealItem?.grams ?? 100)
  );

  useEffect(() => {
    if (mealItem?.grams !== undefined) {
      setGrams(mealItem.grams);
    }
  }, [mealItem?.grams]);

  const unit = foodUnit(mealItem?.name.en ?? name);
  const amount = toUnitAmount(unit, grams ?? 0);
  const isCount = unit.unit === "piece" || unit.unit === "slice";
  const amountText = String(isCount ? roundAmount(unit.unit, amount) : Math.round(amount));
  // "pcs" / "slices" in the user's language, without the number.
  const unitSuffix = isCount
    ? formatAmountParts({ value: Number(amountText), unit: unit.unit }, t).replace(amountText, "").trim()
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
      <ScreenHeader scrollY={scrollY}>
        <ScreenHeaderBackButton />
        <ScreenHeaderTitle revealOnScroll title="Ingredient" />
        {mealItem ? (
          <Button
            size="sm"
            variant="secondary"
            style={styles.headerButton}
            accessibilityRole="button"
            accessibilityState={{ selected: isFavourite }}
            accessibilityLabel={isFavourite ? t("favourites.remove") : t("favourites.add")}
            onPress={() => {
              // Star it at the portion on screen, not the one it was logged with.
              const starred = toggleFavouriteFood({ ...mealItem, grams: grams ?? mealItem.grams });
              haptic.selection();
              Toast.show({
                text: starred ? t("favourites.added", { name: mealItem.name.en }) : t("favourites.removed"),
                variant: "success",
              });
            }}
          >
            <StarIcon
              size={22}
              color={isFavourite ? color("warning") : color("text")}
              fill={isFavourite ? color("warning") : "transparent"}
            />
          </Button>
        ) : null}
      </ScreenHeader>

      <ScreenMainScrollView
        scrollViewProps={{ onScroll }}
        safeAreaProps={{ edges: [] }}
      >
        <SafeArea edges={["left", "right"]} style={styles.safeArea}>
          <ScreenMainTitle title={name} loading={loading} style={styles.title} />
          <View style={styles.stepper}>
            <PressableScale
              accessibilityLabel={t("meal.less")}
              feedback="selection"
              disabled={loading || lessGrams === null}
              onPress={() => {
                if (lessGrams !== null) setGrams(lessGrams);
              }}
              style={[styles.stepBtn, { backgroundColor: color("fill") }]}
            >
              <MinusIcon size={20} color={color("text")} />
            </PressableScale>
            <TextInput
              value={grams === undefined ? "" : amountText}
              onChangeText={(text) => {
                const numberText = text.replace(/[^0-9.]/g, "");
                setGrams(numberText === "" ? undefined : toGrams(unit, Number(numberText)));
              }}
              pointerEvents="none"
              suffix={unitSuffix}
              inputMode="decimal"
              maxLength={4}
              cardStyle={styles.textInputCard}
              style={{ textAlign: "center" }}
            />
            <PressableScale
              accessibilityLabel={t("meal.more")}
              feedback="selection"
              disabled={loading || moreGrams === null}
              onPress={() => {
                if (moreGrams !== null) setGrams(moreGrams);
              }}
              style={[styles.stepBtn, { backgroundColor: color("fill") }]}
            >
              <PlusIcon size={20} color={color("text")} />
            </PressableScale>
          </View>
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
      </ScreenMainScrollView>

      <ScreenFooter style={{ boxShadow: [] }}>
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

const styles = StyleSheet.create({
  headerButton: {
    aspectRatio: 1,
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
    paddingBottom: space.xl,
  },
  stepBtn: {
    width: 52,
    height: 52,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
  },
  textInputCard: {
    flex: 1,
    borderRadius: radius.full,
    paddingVertical: space.sm,
    paddingHorizontal: space.md,
  },
  carousel: {
    paddingBottom: 32,
  },
});
