import { useRef, useState } from "react";
import { I18nManager, StyleSheet, View } from "react-native";
import { StatusBar } from "expo-status-bar";
import { useRouter } from "expo-router";
import {
  AlertCircleIcon,
  ArrowLeftIcon,
  ArrowRightIcon,
  BookmarkPlusIcon,
  CopyPlusIcon,
  EllipsisVerticalIcon,
  SparklesIcon,
  TrashIcon,
} from "lucide-react-native";
import Animated, { Extrapolation, interpolate, useAnimatedStyle } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import MealMacros from "./MealMacros";
import MealItems from "./MealItems";
import MealMicros from "./MealMicros";
import MealImage from "./MealImage";
import PhotoItemOverlay, { type OverlayItem } from "./PhotoItemOverlay";
import MealAlternatives from "./MealAlternatives";
import AnalysingStatus from "./AnalysingStatus";
import AmountStepper from "./AmountStepper";
import Carousel from "../ui/Carousel";
import Popover from "../ui/Popover";
import PressableScale from "../ui/PressableScale";
import SafeArea from "../ui/SafeArea";
import Text from "../ui/Text";
import {
  ScreenHeader,
  ScreenHeaderActions,
  ScreenHeaderBackButton,
  ScreenHeaderTitle,
} from "../ui/screen/ScreenHeader";
import {
  ScreenFooter,
  ScreenFooterButton,
  ScreenFooterButtonIcon,
  ScreenFooterButtonText,
} from "../ui/screen/ScreenFooter";
import { ScreenMain, ScreenMainScrollView, ScreenMainTitle } from "../ui/screen/ScreenMain";
import useScrollY from "@/lib/hooks/reanimated/useScrollY";
import {
  MAX_SERVINGS,
  MIN_SERVINGS,
  setMealServings,
  updateMeal,
  updateMealItemGrams,
} from "@/lib/db/repositories/mealRepository";
import { foodUnit, stepGrams } from "@/lib/food/foodUnits";
import { formatAmount } from "@/lib/food/formatAmount";
import { getRecipeSavedFrom, saveMealAsRecipe } from "@/lib/db/repositories/recipeRepository";
import { copyMeal } from "@/lib/db/repositories/foodShortcutsRepository";
import { Toast } from "../ui/Toast";
import { LOW_CONFIDENCE, MacrosType, MealAlternative, MealType, MicrosType } from "@/lib/db/types";
import Surface from "../ui/Surface";
import { reidentifyMeal } from "@/lib/meal/analyzeMeal";
import { mealTypeLabel } from "@/lib/meal/mealTypes";
import { useProfile } from "@/lib/db/hooks";
import { haptic } from "@/lib/ui/haptics";
import { radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import logError from "@/lib/utils/logError";
import { useTranslation } from "@/lib/i18n";
import useSafetyGate from "@/lib/body/useSafetyGate";

type Props = {
  loading: boolean;
  name?: string;
  mealType?: MealType;
  mealId?: string;
  /** Meal photo. When present the screen uses the full-bleed photo layout. */
  photoUri?: string;
  /** Server copy of the photo, for meals synced from another device. */
  photoId?: string;
  totalMacros?: MacrosType;
  totalMicros?: MicrosType;
  mealItems?: React.ComponentProps<typeof MealItems>["items"];
  alternatives?: MealAlternative[];
  /** Foods recognised but in no food table: shown so the user knows they aren't counted. */
  unmatched?: string[];
  /** Photo recognition's confidence, 0-1; low asks the user to check the foods. */
  confidence?: number;
  /** Whole-meal multiplier (default 1); items and totals already include it. */
  servings?: number;
};

const HERO_HEIGHT = 340;
const SERVINGS_STEP = 0.5;

export default function Meal({
  loading,
  name,
  mealType,
  mealId,
  photoUri,
  photoId,
  totalMacros,
  totalMicros,
  mealItems,
  alternatives,
  unmatched,
  confidence,
  servings = 1,
}: Props) {
  const { t } = useTranslation();
  const router = useRouter();
  const { color } = useColors();
  const insets = useSafeAreaInsets();
  const isDeletingRef = useRef(false);
  const { scrollY, onScroll } = useScrollY();
  // Eating-disorder gate: the meal's foods, never its calories or macros (ISS-021).
  const { hidesBodyNumbers } = useSafetyGate();
  const rollover = useProfile().data?.dayRolloverMinutes ?? 0;

  const handleSelectAlternative = (label: string) => {
    if (!mealId) return;
    reidentifyMeal(mealId, label).catch((error: unknown) => {
      logError("Failed to switch meal food", error);
    });
  };

  const handleDelete = () => {
    if (!mealId || isDeletingRef.current) return;
    isDeletingRef.current = true;
    haptic.warning();
    // The meal screen leaves on its own once the meal reads as deleted: one
    // navigation, not two racing each other (ISS-046).
    updateMeal(mealId, { status: "deleted" });
  };

  const handleFixMeal = () => {
    if (!mealId) return;
    router.push({ pathname: "/app/(meal)/fix-meal", params: { mealId } });
  };

  const handleDone = () => {
    haptic.success();
    router.dismissTo("/app");
  };

  const handleBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace("/app");
  };

  const handleSaveRecipe = () => {
    if (!mealId) return;
    const alreadySaved = getRecipeSavedFrom(mealId) !== null;
    const recipe = saveMealAsRecipe(mealId, name);
    if (!recipe) {
      Toast.show({ text: t("recipes.saveEmpty"), variant: "error" });
      return;
    }
    haptic.success();
    Toast.show({
      text: alreadySaved ? t("recipes.alreadySaved") : t("recipes.saved", { name: recipe.name }),
      variant: "success",
    });
  };

  const handleLogAgain = () => {
    if (!mealId) return;
    try {
      const copyId = copyMeal(mealId);
      haptic.success();
      Toast.show({ text: t("quickLog.loggedAgain"), variant: "success" });
      router.replace({ pathname: "/app/(meal)/meal", params: { mealId: copyId } });
    } catch (error) {
      logError("Log meal again failed", error);
      Toast.show({ text: t("recipes.saveEmpty"), variant: "error" });
    }
  };

  const deleteOption = [
    ...(loading
      ? []
      : [
          { Icon: CopyPlusIcon, text: t("quickLog.logAgain"), onPress: handleLogAgain },
          { Icon: BookmarkPlusIcon, text: t("recipes.saveAsRecipe"), onPress: handleSaveRecipe },
        ]),
    { Icon: TrashIcon, text: t("common.delete"), onPress: handleDelete, destructive: true },
  ];

  /**
   * One food: step it in its own unit (ml of milk, rotis, grams of biryani).
   * Several foods: scale the whole meal, shown as a multiplier.
   */
  const amountStepper = (id: string) => {
    const only = mealItems?.length === 1 ? mealItems[0] : undefined;
    if (only) {
      const unit = foodUnit(only.name);
      const less = stepGrams(unit, only.grams, -1);
      const more = stepGrams(unit, only.grams, 1);
      return (
        <AmountStepper
          label={formatAmount(only.name, only.grams, t)}
          canLess={less !== null}
          canMore={more !== null}
          onStep={(dir) => {
            const next = dir === 1 ? more : less;
            if (next !== null) updateMealItemGrams(only.id, next);
          }}
        />
      );
    }
    const next = (dir: 1 | -1) => servings + dir * SERVINGS_STEP;
    return (
      <AmountStepper
        label={`${Number.isInteger(servings) ? servings : servings.toFixed(1)}×`}
        canLess={next(-1) >= MIN_SERVINGS}
        canMore={next(1) <= MAX_SERVINGS}
        onStep={(dir) => {
          setMealServings(id, next(dir));
        }}
      />
    );
  };

  const content = (
    <>
      <SafeArea edges={["left", "right"]} style={styles.flex0}>
        {loading ? (
          <AnalysingStatus />
        ) : photoUri || photoId ? (
          <View style={styles.titleBlock}>
            {mealType ? (
              <Text variant="caption" tone="textSecondary">
                {mealTypeLabel(mealType, rollover).toUpperCase()}
              </Text>
            ) : null}
            <Text variant="title1">{name}</Text>
          </View>
        ) : (
          <ScreenMainTitle title={name} description={mealType ? mealTypeLabel(mealType, rollover) : undefined} />
        )}
        {!loading && mealId ? <View style={styles.amount}>{amountStepper(mealId)}</View> : null}
      </SafeArea>
      {hidesBodyNumbers ? (
        <View style={styles.gateSpacer} />
      ) : (
        <Carousel showIndicators style={{ paddingBottom: space.xl }}>
          <MealMacros macros={totalMacros} loading={loading} />
          <MealMicros source="meal" id={mealId} micros={totalMicros} loading={loading} />
        </Carousel>
      )}
      <SafeArea edges={["left", "right"]} style={[styles.flex0, styles.lower]}>
        {!loading && confidence !== undefined && confidence < LOW_CONFIDENCE ? (
          <Surface style={styles.unsure} accessibilityRole="alert">
            <AlertCircleIcon size={18} color={color("warning")} />
            <Text variant="subhead" style={styles.flex1}>
              {t("meal.unsure")}
            </Text>
          </Surface>
        ) : null}
        <MealAlternatives alternatives={alternatives} onSelect={handleSelectAlternative} disabled={loading} />
        {!loading && unmatched && unmatched.length > 0 ? (
          <Text variant="caption" tone="textSecondary" style={styles.unmatched}>
            {t("meal.notFound", { list: unmatched.join(", ") })}
          </Text>
        ) : null}
        <MealItems loading={loading} items={mealItems} hideCalories={hidesBodyNumbers} />
      </SafeArea>
    </>
  );

  const footer = (
    <ScreenFooter>
      <ScreenFooterButton variant="outline" onPress={handleFixMeal} disabled={loading} style={styles.relative}>
        <ScreenFooterButtonIcon Icon={SparklesIcon} fill={color("text")} />
        <ScreenFooterButtonText text={t("meal.fixResults")} />
      </ScreenFooterButton>
      <ScreenFooterButton onPress={handleDone}>{t("common.done")}</ScreenFooterButton>
    </ScreenFooter>
  );

  if (!photoUri && !photoId) {
    return (
      <ScreenMain edges={[]}>
        <ScreenHeader scrollY={scrollY}>
          <ScreenHeaderBackButton />
          <ScreenHeaderTitle revealOnScroll title={name ?? "Meal"} />
          <ScreenHeaderActions options={deleteOption} />
        </ScreenHeader>
        <ScreenMainScrollView scrollViewProps={{ onScroll }} safeAreaProps={{ edges: [] }}>
          {content}
        </ScreenMainScrollView>
        {footer}
      </ScreenMain>
    );
  }

  return (
    <PhotoLayout
      photoUri={photoUri}
      photoId={photoId}
      title={loading ? "" : (name ?? "")}
      scrollY={scrollY}
      onScroll={onScroll}
      topInset={insets.top}
      onBack={handleBack}
      deleteOption={deleteOption}
      footer={footer}
      overlayItems={loading ? [] : (mealItems ?? [])}
    >
      {content}
    </PhotoLayout>
  );
}

type PhotoLayoutProps = {
  photoUri?: string;
  photoId?: string;
  title: string;
  scrollY: ReturnType<typeof useScrollY>["scrollY"];
  onScroll: ReturnType<typeof useScrollY>["onScroll"];
  topInset: number;
  onBack: () => void;
  deleteOption: React.ComponentProps<typeof Popover>["options"];
  footer: React.ReactNode;
  /** Foods placed on the photo: outlined, tap to fix (ISS-056). */
  overlayItems: OverlayItem[];
  children: React.ReactNode;
};

/**
 * Cal AI result layout: the photo fills the top, content sits on a rounded
 * sheet that scrolls up over it, and a solid header with the meal name fades
 * in once the photo is gone.
 */
function PhotoLayout({
  photoUri,
  photoId,
  title,
  scrollY,
  onScroll,
  topInset,
  onBack,
  deleteOption,
  footer,
  overlayItems,
  children,
}: PhotoLayoutProps) {
  const [photoSize, setPhotoSize] = useState<{ width: number; height: number }>();
  const { t } = useTranslation();
  const { color } = useColors();
  const barHeight = topInset + 60;

  const photoStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: interpolate(scrollY.value, [-200, 0, HERO_HEIGHT], [-100, 0, HERO_HEIGHT * 0.4], Extrapolation.CLAMP) },
      { scale: interpolate(scrollY.value, [-200, 0], [1.5, 1], Extrapolation.CLAMP) },
    ],
  }));

  const barStyle = useAnimatedStyle(() => ({
    opacity: interpolate(scrollY.value, [HERO_HEIGHT - barHeight - 60, HERO_HEIGHT - barHeight], [0, 1], Extrapolation.CLAMP),
  }));

  return (
    <View style={[styles.flex1, { backgroundColor: color("bg") }]}>
      {/* Light icons over the photo */}
      <StatusBar style="light" />
      <Animated.ScrollView
        onScroll={onScroll}
        scrollEventThrottle={16}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        <Animated.View style={[styles.hero, photoStyle]}>
          <MealImage
            photoUri={photoUri}
            photoId={photoId}
            style={StyleSheet.absoluteFill}
            contentFit="cover"
            transition={200}
            onLoad={(event) => {
              setPhotoSize({ width: event.source.width, height: event.source.height });
            }}
          />
          <PhotoItemOverlay items={overlayItems} photo={photoSize} />
        </Animated.View>
        <View style={[styles.sheet, { backgroundColor: color("bg") }]}>{children}</View>
      </Animated.ScrollView>

      {/* Solid bar that fades in over the photo once scrolled */}
      <Animated.View
        pointerEvents="none"
        style={[
          styles.bar,
          { height: barHeight, paddingTop: topInset, backgroundColor: color("bg"), borderColor: color("border") },
          barStyle,
        ]}
      >
        <Text variant="headline" numberOfLines={1} style={styles.barTitle}>
          {title}
        </Text>
      </Animated.View>

      {/* Round controls float above everything */}
      <View pointerEvents="box-none" style={[styles.controls, { paddingTop: topInset + space.sm }]}>
        <PressableScale
          onPress={onBack}
          accessibilityLabel={t("common.back")}
          style={[styles.round, { backgroundColor: color("black", 0.4) }]}
        >
          {I18nManager.isRTL ? (
            <ArrowRightIcon size={22} color={color("white")} />
          ) : (
            <ArrowLeftIcon size={22} color={color("white")} />
          )}
        </PressableScale>
        <Popover
          trigger={
            <PressableScale accessibilityLabel={t("common.more")} style={[styles.round, { backgroundColor: color("black", 0.4) }]}>
              <EllipsisVerticalIcon size={22} color={color("white")} />
            </PressableScale>
          }
          options={deleteOption}
        />
      </View>

      {footer}
    </View>
  );
}

const styles = StyleSheet.create({
  unmatched: {
    paddingTop: space.sm,
  },
  gateSpacer: {
    height: space.xl,
  },
  unsure: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    marginBottom: space.lg,
  },
  amount: {
    paddingBottom: space.lg,
  },
  flex0: {
    flex: 0,
  },
  flex1: {
    flex: 1,
  },
  relative: {
    position: "relative",
  },
  titleBlock: {
    gap: space.xs,
    paddingBottom: space.lg,
  },
  lower: {
    gap: space.xl,
  },
  scrollContent: {
    paddingBottom: space.xl,
  },
  hero: {
    height: HERO_HEIGHT,
    width: "100%",
  },
  sheet: {
    marginTop: -radius.lg,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    paddingTop: space.xl,
    minHeight: 400,
  },
  bar: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 72,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  barTitle: {
    textAlign: "center",
  },
  controls: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: space.lg,
  },
  round: {
    width: 44,
    height: 44,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
  },
});
