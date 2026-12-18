import { memo, useState } from "react";
import { useRouter } from "expo-router";
import { AlertCircleIcon, CheckIcon, Trash2Icon } from "lucide-react-native";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import Animated from "react-native-reanimated";
import Button from "../ui/Button";
import PressableRow from "../ui/PressableRow";
import Skeleton from "../ui/Skeleton";
import Surface from "../ui/Surface";
import Text from "../ui/Text";
import { Toast } from "../ui/Toast";
import MealImage from "../meal/MealImage";
import { deleteMeal } from "@/lib/db/repositories/mealRepository";
import { isNotFood, retryMealPhoto } from "@/lib/meal/analyzeMeal";
import { handleAuthRequiredError } from "@/lib/auth/authModalBus";
import { getPaywallGateReason } from "@/lib/pricing/entitlementStore";
import { Meal } from "@/shared/domain";
import { formatMealSummary } from "@/lib/meal/mealTypes";
import { formatTime } from "@/lib/units/temporal";
import { continuousCurve, gutter, radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { listExiting, listLayout } from "@/lib/ui/motion";
import { eatPlanMealWithFeedback } from "../mealPlan/eatPlanMeal";
import PressableScale from "../ui/PressableScale";
import type { NextPlanMeal } from "./HomeMealPlanCard";

const THUMB = 44;

/** The meal's photo; nothing at all when there isn't one (no placeholder tile). */
const MealThumb = memo(function MealThumb({ meal }: { meal: Meal }) {
  if (!meal.photoUri && !meal.photoId) return null;
  return (
    <MealImage
      photoUri={meal.photoUri}
      photoId={meal.photoId}
      recyclingKey={meal.id}
      style={styles.thumb}
      contentFit="cover"
      transition={200}
    />
  );
});

/** Meal row: photo, name, one line of numbers, time. */
const MealRow = memo(function MealRow({ meal }: { meal: Meal }) {
  const router = useRouter();
  const { color } = useColors();
  const [retrying, setRetrying] = useState(false);
  const analysing = meal.status === "pending" || meal.status === "processing";
  const failed = meal.status === "error";
  const macros = meal.totalMacros;
  const title = meal.name ?? "Untitled meal";
  const timeText = formatTime(meal.createdAt);

  const handleRetry = () => {
    if (!meal.photoUri || retrying) return;
    setRetrying(true);
    retryMealPhoto(meal.id)
      .catch((error: unknown) => {
        if (
          handleAuthRequiredError(error, "Sign in to analyze meal photos.", () => {
            void retryMealPhoto(meal.id).catch(() => undefined);
          })
        ) {
          return;
        }
        if (getPaywallGateReason(error)) {
          Toast.show({
            text: error instanceof Error ? error.message : "Free AI scan limit reached.",
            variant: "error",
          });
          router.push({ pathname: "/app/(settings)/pro", params: { reason: "quota" } });
          return;
        }
        Toast.show({ text: isNotFood(error) ? "No food found in this photo. Try another one." : "Couldn't analyse. Tap to retry", variant: "error" });
      })
      .finally(() => {
        setRetrying(false);
      });
  };

  const body = (
    <>
      <MealThumb meal={meal} />
      <View style={styles.body}>
        <Text variant="body" weight="500" numberOfLines={1}>
          {analysing ? "Analysing food…" : title}
        </Text>
        {analysing ? (
          <Skeleton style={{ height: 10, width: "60%", borderRadius: radius.full }} />
        ) : failed ? (
          <View style={styles.inline}>
            <AlertCircleIcon size={14} color={color("danger")} />
            <Text variant="subhead" tone="danger" numberOfLines={1} style={styles.shrink}>
              Couldn’t analyse. Tap to retry
            </Text>
          </View>
        ) : !macros ? (
          <Text variant="subhead" tone="textSecondary" numeric>
            {timeText}
          </Text>
        ) : (
          <Text variant="subhead" tone="textSecondary" numeric numberOfLines={1}>
            {`Protein ${Math.round(macros.protein)} · Carbs ${Math.round(macros.carbs)} · Fat ${Math.round(macros.fat)} g`}
          </Text>
        )}
      </View>
      {failed || analysing || !macros ? null : (
        <View style={styles.trailing}>
          <Text variant="headline" numeric>
            {Math.round(macros.calories).toLocaleString()}
            <Text variant="caption" tone="textTertiary">
              {" kcal"}
            </Text>
          </Text>
          <Text variant="caption" tone="textTertiary" numeric>
            {timeText}
          </Text>
        </View>
      )}
      {failed ? (
        <View style={styles.failedActions}>
          {meal.photoUri ? (
            <Button
              size="sm"
              variant="secondary"
              disabled={retrying}
              onPress={handleRetry}
              accessibilityLabel="Try again"
            >
              {retrying ? <ActivityIndicator size="small" color={color("text")} /> : "Try again"}
            </Button>
          ) : null}
          <Button
            size="sm"
            variant="ghost"
            disabled={retrying}
            onPress={() => {
              deleteMeal(meal.id);
            }}
            accessibilityLabel="Delete"
            style={styles.deleteBtn}
          >
            <Trash2Icon size={16} color={color("danger")} />
          </Button>
        </View>
      ) : null}
    </>
  );

  if (failed) return <View style={styles.row}>{body}</View>;

  const a11yLabel = analysing
    ? "Analysing food…"
    : !macros
      ? `${title}, ${timeText}`
      : `${title}, ${timeText}, ${Math.round(macros.calories)} kcal, ${Math.round(macros.protein)}g P, ${Math.round(macros.carbs)}g C, ${Math.round(macros.fat)}g F`;

  return (
    <PressableRow
      accessibilityRole="button"
      accessibilityLabel={a11yLabel}
      onPress={() => {
        router.push({ pathname: "/app/(meal)/meal", params: { mealId: meal.id } });
      }}
      style={styles.row}
    >
      {body}
    </PressableRow>
  );
});

/**
 * The plan's next meal, as the last row of the day's list: tick it once it's
 * eaten (it lands in the log above), tap the rest to see the day in Diet.
 */
function UpNextRow({ next }: { next: NextPlanMeal }) {
  const router = useRouter();
  const { color } = useColors();
  const { meal, key, slot } = next;
  const protein = Math.round(
    meal.totalMacros?.protein ?? meal.foods.reduce((sum, f) => sum + f.macros.protein, 0),
  );

  const eat = () => {
    eatPlanMealWithFeedback(key, meal);
  };

  return (
    <View style={styles.row}>
      <PressableScale
        feedback="none"
        scaleTo={0.9}
        hitSlop={8}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: false }}
        accessibilityLabel={`Mark ${meal.name} as eaten`}
        onPress={eat}
        style={[styles.check, { borderColor: color("accent") }]}
      >
        <CheckIcon size={16} strokeWidth={2.5} color={color("accent")} />
      </PressableScale>
      <PressableScale
        scaleTo={0.99}
        accessibilityRole="button"
        accessibilityLabel={`Next: ${slot}, ${meal.name}, ${formatMealSummary(meal.totalCalories, protein)}`}
        onPress={() => {
          router.push("/app/(tabs)/diet");
        }}
        style={styles.nextBody}
      >
        <View style={styles.body}>
          <Text variant="overline" tone="accent" numberOfLines={1}>
            {slot}
          </Text>
          <Text variant="body" weight="500" numberOfLines={2}>
            {meal.name}
          </Text>
          {/* What it brings to the day, in the two numbers the summary above tracks. */}
          <View style={styles.nextNumbers}>
            <Text variant="subhead" weight="600" numeric>
              {Math.round(meal.totalCalories).toLocaleString()}
              <Text variant="subhead" tone="textTertiary">
                {" kcal,"}
              </Text>
            </Text>
            <Text variant="subhead" weight="600" numeric>
              {protein}
              <Text variant="subhead" tone="textTertiary">
                {` g protein`}
              </Text>
            </Text>
          </View>
        </View>
      </PressableScale>
    </View>
  );
}

type Props = {
  meals: Meal[];
  /**
   * `next`: today on Home: only the plan's next meal, plus any photo still
   * analysing or failed (those need you). `all`: every logged meal, under a header.
   */
  mode?: "next" | "all";
  /** The plan's next meal (`next` mode). */
  next?: NextPlanMeal | null;
  /** Header for `all` mode; "Meals" by default. */
  title?: string;
  /** Pad to the screen gutter itself (off inside a screen that already does). */
  inset?: boolean;
};

const needsAttention = (m: Meal) =>
  m.status === "pending" || m.status === "processing" || m.status === "error";

/**
 * The day's food. Logging itself is the tab bar's + button, so no buttons here,
 * and nothing at all when there's nothing to show.
 */
export default function HomeRecentlyLogged({
  meals,
  mode = "all",
  next,
  title,
  inset = true,
}: Props) {
  const { color } = useColors();
  const live = meals.filter((m) => m.status !== "deleted");
  const visible = mode === "next" ? live.filter(needsAttention) : live;
  const shownNext = mode === "next" ? next : null;

  if (visible.length === 0 && !shownNext) return null;

  return (
    <View style={[styles.section, inset && styles.inset]}>
      {mode === "all" ? (
        <Text variant="overline" tone="textSecondary" style={styles.sectionLabel}>
          {title ?? "Meals"}
        </Text>
      ) : null}
      <Surface padding="none">
        {visible.map((meal, i) => (
          <Animated.View key={meal.id} exiting={listExiting} layout={listLayout}>
            {i > 0 ? (
              <View style={[styles.separator, { backgroundColor: color("border") }]} />
            ) : null}
            <MealRow meal={meal} />
          </Animated.View>
        ))}
        {shownNext ? (
          <Animated.View key={shownNext.key} layout={listLayout}>
            {visible.length > 0 ? (
              <View style={[styles.separator, { backgroundColor: color("border") }]} />
            ) : null}
            <UpNextRow next={shownNext} />
          </Animated.View>
        ) : null}
      </Surface>
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: space.xs,
  },
  inset: {
    paddingHorizontal: gutter,
    paddingTop: space.md,
  },
  sectionLabel: {
    paddingBottom: space.xs,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    minHeight: 64,
  },
  separator: {
    height: StyleSheet.hairlineWidth,
    marginStart: space.lg,
  },
  thumb: {
    width: THUMB,
    height: THUMB,
    borderRadius: radius.md,
    ...continuousCurve,
  },
  trailing: {
    alignItems: "flex-end",
    gap: 2,
    flexShrink: 0,
  },
  body: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  inline: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
  },
  shrink: {
    flexShrink: 1,
  },
  failedActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
  },
  deleteBtn: {
    paddingHorizontal: space.sm,
  },
  check: {
    width: 32,
    height: 32,
    borderRadius: radius.full,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
  },
  nextNumbers: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
  },
  nextBody: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
  },
});
