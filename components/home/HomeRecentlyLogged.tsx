import { memo, useEffect, useState } from "react";
import { useRouter } from "expo-router";
import { AlertCircleIcon, Trash2Icon } from "lucide-react-native";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import Button from "../ui/Button";
import PressableRow from "../ui/PressableRow";
import Skeleton from "../ui/Skeleton";
import Surface from "../ui/Surface";
import Text from "../ui/Text";
import { Toast } from "../ui/Toast";
import FoodRow from "../meal/FoodRow";
import MealImage from "../meal/MealImage";
import { mealSlot } from "../meal/mealSlot";
import { deleteMeal } from "@/lib/db/repositories/mealRepository";
import { isNotFood, retryMealPhoto } from "@/lib/meal/analyzeMeal";
import { handleAuthRequiredError } from "@/lib/auth/authModalBus";
import { getPaywallGateReason } from "@/lib/pricing/entitlementStore";
import { useProfile } from "@/lib/db/hooks";
import { isQueuedTextMeal } from "@/lib/db/repositories/textMealQueueRepository";
import { dayRollover, type Meal } from "@/shared/domain";
import { mealTypeLabel } from "@/lib/meal/mealTypes";
import { formatTime } from "@/lib/units/temporal";
import { continuousCurve, radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { listExiting, listLayout } from "@/lib/ui/motion";

const THUMB = 44;
const GLOW_MS = 1200;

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
  // Typed while offline: it is waiting, not being read.
  const queued = analysing && isQueuedTextMeal(meal.id);
  const rollover = dayRollover(useProfile().data);

  const open = () => {
    router.push({ pathname: "/app/(meal)/meal", params: { mealId: meal.id } });
  };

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
        Toast.show({ text: isNotFood(error) ? "No food found in this photo. Try another one." : "Couldn't read this photo. Try again, or type what you ate.", variant: "error" });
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
          {analysing && !queued ? "Reading your meal…" : title}
        </Text>
        {queued ? (
          <Text variant="caption" tone="textSecondary">
            {"Counts when you're back online"}
          </Text>
        ) : analysing ? (
          <Skeleton style={{ height: 10, width: "60%", borderRadius: radius.full }} />
        ) : failed ? (
          <View style={styles.inline}>
            <AlertCircleIcon size={14} color={color("textSecondary")} />
            <Text variant="subhead" tone="textSecondary" numberOfLines={1} style={styles.shrink}>
              Couldn’t read this one
            </Text>
          </View>
        ) : (
          <Text variant="caption" tone="textSecondary" numeric>
            {timeText}
          </Text>
        )}
      </View>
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
            <Trash2Icon size={16} color={color("textSecondary")} />
          </Button>
        </View>
      ) : null}
    </>
  );

  if (failed) return <View style={styles.row}>{body}</View>;

  if (macros && !analysing) {
    const look = mealSlot(meal.mealType);
    return (
      <FoodRow
        name={title}
        meta={[meal.mealType ? mealTypeLabel(meal.mealType, rollover) : undefined, timeText].filter(Boolean).join(" · ")}
        calories={macros.calories}
        family={look.family}
        icon={look.icon}
        onPress={open}
      />
    );
  }

  const a11yLabel = queued ? `${title}, counts when you're back online` : analysing ? "Reading your meal" : `${title}, ${timeText}`;

  return (
    <PressableRow
      accessibilityRole="button"
      accessibilityLabel={a11yLabel}
      onPress={open}
      style={styles.row}
    >
      {body}
    </PressableRow>
  );
});

type Props = {
  meals: Meal[];
  title: string;
};

/** The day's food, newest first. Nothing at all when there's nothing to show. */
export default function HomeRecentlyLogged({ meals, title }: Props) {
  const { color } = useColors();
  const visible = meals.filter((m) => m.status !== "deleted").sort((a, b) => b.createdAt - a.createdAt);
  // Meals here when the list first showed aren't news.
  const [known] = useState(() => new Set(visible.map((m) => m.id)));
  if (visible.length === 0) return null;
  const total = Math.round(visible.reduce((sum, m) => sum + (m.totalMacros?.calories ?? 0), 0));

  return (
    <View style={styles.section}>
      <View style={styles.header}>
        <Text variant="title2" accessibilityRole="header">
          {title}
        </Text>
        <Text variant="caption" tone="textSecondary" numeric>
          {`${total.toLocaleString()} kcal`}
        </Text>
      </View>
      <Surface padding="none">
        {visible.map((meal, i) => (
          <Animated.View key={meal.id} exiting={listExiting} layout={listLayout}>
            {i > 0 ? <View style={[styles.separator, { backgroundColor: color("border") }]} /> : null}
            {known.has(meal.id) ? null : <NewRowGlow />}
            <MealRow meal={meal} />
          </Animated.View>
        ))}
      </Surface>
    </View>
  );
}

/** A meal just logged sits on a soft background that fades out. None with reduced motion. */
function NewRowGlow() {
  const { color } = useColors();
  const reduceMotion = useReducedMotion();
  const opacity = useSharedValue(reduceMotion ? 0 : 1);
  useEffect(() => {
    opacity.set(withTiming(0, { duration: GLOW_MS }));
  }, [opacity]);
  const style = useAnimatedStyle(() => ({ opacity: opacity.get() }));
  return <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: color("fill") }, style]} />;
}

const styles = StyleSheet.create({
  section: {
    gap: space.sm,
  },
  header: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
    gap: space.md,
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
});
