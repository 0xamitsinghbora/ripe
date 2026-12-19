import { useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { StatusBar } from "expo-status-bar";
import { useRouter } from "expo-router";
import safeGoBack from "@/lib/ui/safeGoBack";
import {
  AlertCircleIcon,
  ArrowLeftIcon,
  BookmarkPlusIcon,
  CopyPlusIcon,
  EllipsisVerticalIcon,
  PencilLineIcon,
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
import Title from "../ui/Title";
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
  getMeal,
  MAX_SERVINGS,
  MIN_SERVINGS,
  setMealServings,
  updateMeal,
  updateMealItemGrams,
} from "@/lib/db/repositories/mealRepository";
import { foodUnit, stepGrams } from "@/shared/food/foodUnits";
import { formatAmount } from "@/lib/food/formatAmount";
import { getRecipeSavedFrom, saveMealAsRecipe } from "@/lib/db/repositories/recipeRepository";
import { copyMeal } from "@/lib/db/repositories/foodShortcutsRepository";
import { Toast } from "../ui/Toast";
import { LOW_CONFIDENCE, Macros, MealAlternative, MealType, Micros, dayRollover } from "@/shared/domain";
import Surface from "../ui/Surface";
import { reidentifyMeal } from "@/lib/meal/analyzeMeal";
import { handleAuthRequiredError } from "@/lib/auth/authModalBus";
import { getPaywallGateReason } from "@/lib/pricing/entitlementStore";
import { mealTypeLabel } from "@/lib/meal/mealTypes";
import { useProfile } from "@/lib/db/hooks";
import { haptic } from "@/lib/ui/haptics";
import { continuousCurve, radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import logError from "@/lib/utils/logError";

type Props = {
  loading: boolean;
  name?: string;
  mealType?: MealType;
  mealId?: string;
  /** Meal photo. When present the screen uses the full-bleed photo layout. */
  photoUri?: string;
  /** Server copy of the photo (GET /v1/photos/:id). */
  photoId?: string;
  totalMacros?: Macros;
  totalMicros?: Micros;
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
  const router = useRouter();
  const { color } = useColors();
  const insets = useSafeAreaInsets();
  const isDeletingRef = useRef(false);
  const { scrollY, onScroll } = useScrollY();
  const rollover = dayRollover(useProfile().data);

  const handleSelectAlternative = (label: string) => {
    if (!mealId) return;
    reidentifyMeal(mealId, label).catch((error: unknown) => {
      if (
        handleAuthRequiredError(error, "Sign in to switch meal items with AI.", () => {
          void reidentifyMeal(mealId, label).catch(() => undefined);
        })
      ) {
        return;
      }
      if (getPaywallGateReason(error)) {
        Toast.show({
          text: error instanceof Error ? error.message : "Free AI limit reached.",
          variant: "error",
        });
        router.push({ pathname: "/app/(settings)/pro", params: { reason: "quota" } });
        return;
      }
      logError("Failed to switch meal food", error);
      Toast.show({ text: "Could not switch meal item right now.", variant: "error" });
    });
  };

  const handleDelete = () => {
    if (!mealId || isDeletingRef.current) return;
    isDeletingRef.current = true;
    const previous = getMeal(mealId)?.status;
    haptic.warning();
    // The meal screen leaves on its own once the meal reads as deleted: one
    // navigation, not two racing each other.
    updateMeal(mealId, { status: "deleted" });
    if (previous) {
      Toast.show({
        text: name ? `Deleted ${name}` : "Meal deleted",
        action: {
          label: "Undo",
          onPress: () => {
            updateMeal(mealId, { status: previous });
          },
        },
      });
    }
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
    safeGoBack(router);
  };

  const handleSaveRecipe = () => {
    if (!mealId) return;
    const alreadySaved = getRecipeSavedFrom(mealId) !== null;
    const recipe = saveMealAsRecipe(mealId, name);
    if (!recipe) {
      Toast.show({ text: "This meal has no foods to save yet.", variant: "error" });
      return;
    }
    haptic.success();
    Toast.show({
      text: alreadySaved ? "Already in your recipes" : `Saved "${recipe.name}" to your recipes`,
      variant: "success",
    });
  };

  const handleLogAgain = () => {
    if (!mealId) return;
    try {
      const copyId = copyMeal(mealId);
      haptic.success();
      Toast.show({ text: "Logged again for now", variant: "success" });
      router.replace({ pathname: "/app/(meal)/meal", params: { mealId: copyId } });
    } catch (error) {
      logError("Log meal again failed", error);
      Toast.show({ text: "Couldn't log this meal again.", variant: "error" });
    }
  };

  const deleteOption = [
    ...(loading
      ? []
      : [
          { Icon: CopyPlusIcon, text: "Log again", onPress: handleLogAgain },
          { Icon: BookmarkPlusIcon, text: "Save as recipe", onPress: handleSaveRecipe },
        ]),
    { Icon: TrashIcon, text: "Delete", onPress: handleDelete, destructive: true },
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
          label={formatAmount(only.name, only.grams)}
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
              <View style={[styles.mealTypePill, continuousCurve, { backgroundColor: color("diet", 0.16) }]}>
                <Text variant="overline" tone="diet">
                  {mealTypeLabel(mealType, rollover)}
                </Text>
              </View>
            ) : null}
            <Title variant="title1">{name}</Title>
          </View>
        ) : (
          <ScreenMainTitle title={name} description={mealType ? mealTypeLabel(mealType, rollover) : undefined} />
        )}
        {!loading && mealId ? <View style={styles.amount}>{amountStepper(mealId)}</View> : null}
      </SafeArea>
      <Carousel showIndicators style={{ paddingBottom: space["2xl"] }}>
        <MealMacros macros={totalMacros} loading={loading} />
        <MealMicros source="meal" id={mealId} micros={totalMicros} loading={loading} />
      </Carousel>
      <SafeArea edges={["left", "right"]} style={[styles.flex0, styles.lower]}>
        {!loading && confidence !== undefined && confidence < LOW_CONFIDENCE ? (
          <Surface
            style={[
              styles.unsure,
              {
                backgroundColor: color("warning", 0.12),
                borderColor: color("warning", 0.4),
              },
            ]}
            accessibilityRole="alert"
          >
            <AlertCircleIcon size={18} color={color("warning")} />
            <Text variant="subhead" style={styles.flex1}>
              Ripe isn’t sure about this meal. Check the foods and amounts, or pick a better match below.
            </Text>
          </Surface>
        ) : null}
        <MealAlternatives alternatives={alternatives} onSelect={handleSelectAlternative} disabled={loading} />
        {!loading && unmatched && unmatched.length > 0 ? (
          <Text variant="caption" tone="textSecondary" style={styles.unmatched}>
            {`Not in our food tables, so not counted: ${unmatched.join(", ")}. Tap Fix results to describe it another way.`}
          </Text>
        ) : null}
        <MealItems loading={loading} items={mealItems} />
      </SafeArea>
    </>
  );

  const footer = (
    <ScreenFooter>
      <ScreenFooterButton variant="secondary" onPress={handleFixMeal} disabled={loading} style={styles.relative}>
        <ScreenFooterButtonIcon Icon={PencilLineIcon} />
        <ScreenFooterButtonText text="Fix results" />
      </ScreenFooterButton>
      <ScreenFooterButton onPress={handleDone}>Done</ScreenFooterButton>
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
  /** Foods placed on the photo: outlined, tap to fix. */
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
        <View style={[styles.sheet, continuousCurve, { backgroundColor: color("bg") }]}>{children}</View>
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
          accessibilityLabel="Back"
          style={[styles.round, { backgroundColor: color("black", 0.4) }]}
        >
          <ArrowLeftIcon size={22} color={color("white")} />
        </PressableScale>
        <Popover
          trigger={
            <PressableScale accessibilityLabel="More options" style={[styles.round, { backgroundColor: color("black", 0.4) }]}>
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
  mealTypePill: {
    alignSelf: "flex-start",
    paddingHorizontal: space.sm,
    paddingVertical: 3,
    borderRadius: radius.sm,
    marginBottom: 2,
  },
  lower: {
    gap: space["2xl"],
  },
  scrollContent: {
    paddingBottom: space["2xl"],
  },
  hero: {
    height: HERO_HEIGHT,
    width: "100%",
  },
  sheet: {
    marginTop: -radius.xl,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    paddingTop: space["2xl"],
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
