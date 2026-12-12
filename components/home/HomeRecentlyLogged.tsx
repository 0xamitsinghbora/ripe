import { memo, useState } from "react";
import { useRouter } from "expo-router";
import { AlertCircleIcon, CameraIcon, PencilLineIcon, Trash2Icon, UtensilsIcon } from "lucide-react-native";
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
import { isPaymentRequired } from "@/lib/subscription/subscription";
import { Meal } from "@/lib/db/types";
import { formatTime } from "@/lib/units/temporal";
import { continuousCurve, gutter, radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { listExiting, listLayout } from "@/lib/ui/motion";
import { useTranslation } from "@/lib/i18n";

const THUMB = 52;

const MealThumb = memo(function MealThumb({ meal }: { meal: Meal }) {
  const { color } = useColors();
  if (meal.photoUri || meal.photoId) {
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
  }
  return (
    <View style={[styles.thumb, styles.thumbEmpty, { backgroundColor: color("fill") }]}>
      <UtensilsIcon size={20} strokeWidth={1.75} color={color("textTertiary")} />
    </View>
  );
});

/** Meal row: photo, name, one line of numbers, time. */
const MealRow = memo(function MealRow({ meal, hideNumbers }: { meal: Meal; hideNumbers: boolean }) {
  const { t } = useTranslation();
  const router = useRouter();
  const { color } = useColors();
  const [retrying, setRetrying] = useState(false);
  const analysing = meal.status === "pending" || meal.status === "processing";
  const failed = meal.status === "error";
  const macros = meal.totalMacros;
  const title = meal.name ?? t("home.untitled");
  const timeText = formatTime(meal.createdAt);

  const handleRetry = () => {
    if (!meal.photoUri || retrying) return;
    setRetrying(true);
    retryMealPhoto(meal.id)
      .catch((error: unknown) => {
        if (isPaymentRequired(error)) {
          router.push("/app/paywall?source=photo_limit");
          return;
        }
        Toast.show({ text: t(isNotFood(error) ? "meal.notFood" : "home.analyseFailed"), variant: "error" });
      })
      .finally(() => {
        setRetrying(false);
      });
  };

  const body = (
    <>
      <MealThumb meal={meal} />
      <View style={styles.body}>
        {/* Time shares the title row, so the macro line gets the full width. */}
        <View style={styles.titleRow}>
          <Text variant="body" weight="500" numberOfLines={1} style={styles.shrink}>
            {analysing ? t("home.analysing") : title}
          </Text>
          {failed ? null : (
            <Text variant="caption" tone="textTertiary" numeric>
              {timeText}
            </Text>
          )}
        </View>
        {analysing ? (
          <Skeleton style={{ height: 10, width: "60%", borderRadius: radius.full }} />
        ) : failed ? (
          <View style={styles.inline}>
            <AlertCircleIcon size={14} color={color("danger")} />
            <Text variant="subhead" tone="danger" numberOfLines={1} style={styles.shrink}>
              {t("home.analyseFailed")}
            </Text>
          </View>
        ) : hideNumbers || !macros ? null : (
          <Text variant="subhead" tone="textSecondary" numeric numberOfLines={1}>
            <Text variant="subhead" weight="600" numeric>
              {`${Math.round(macros.calories).toLocaleString()} kcal`}
            </Text>
            {"  "}
            <Text variant="subhead" color={color("protein")} numeric>
              {`P ${Math.round(macros.protein)}`}
            </Text>
            {"  "}
            <Text variant="subhead" color={color("carbs")} numeric>
              {`C ${Math.round(macros.carbs)}`}
            </Text>
            {"  "}
            <Text variant="subhead" color={color("fat")} numeric>
              {`F ${Math.round(macros.fat)}`}
            </Text>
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
              accessibilityLabel={t("meal.retryAnalysis")}
            >
              {retrying ? <ActivityIndicator size="small" color={color("text")} /> : t("meal.retryAnalysis")}
            </Button>
          ) : null}
          <Button
            size="sm"
            variant="ghost"
            disabled={retrying}
            onPress={() => {
              deleteMeal(meal.id);
            }}
            accessibilityLabel={t("common.delete")}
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
    ? t("home.analysing")
    : hideNumbers || !macros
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

type Props = {
  meals: Meal[];
  /** No calories or macros on the rows (eating-disorder safety gate). */
  hideNumbers?: boolean;
  /** Offer the log buttons when the day is empty (today only). */
  canLog?: boolean;
};

export default function HomeRecentlyLogged({ meals, hideNumbers = false, canLog = true }: Props) {
  const { t } = useTranslation();
  const router = useRouter();
  const { color } = useColors();
  const visible = meals.filter((m) => m.status !== "deleted");

  if (visible.length === 0) {
    if (!canLog) return null;
    return (
      <View style={styles.section}>
        <Text variant="title2">{t("home.emptyTitle")}</Text>
        <Text variant="subhead" tone="textSecondary">
          {t("home.emptyDay")}
        </Text>
        <View style={styles.emptyActions}>
          <Button
            style={styles.flex}
            onPress={() => {
              router.push("/app/(add)/camera");
            }}
          >
            <CameraIcon size={18} strokeWidth={2} color={color("bg")} />
            <Text variant="headline" color={color("bg")}>
              {t("addMenu.scanFood")}
            </Text>
          </Button>
          <Button
            variant="secondary"
            style={styles.flex}
            onPress={() => {
              router.push("/app/(add)/manual-meal");
            }}
          >
            <PencilLineIcon size={18} strokeWidth={2} color={color("text")} />
            <Text variant="headline">{t("home.describe")}</Text>
          </Button>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.section}>
      <Text variant="title2">{t("home.meals")}</Text>
      <Surface padding="none">
        {visible.map((meal, i) => (
          <Animated.View key={meal.id} exiting={listExiting} layout={listLayout}>
            {i > 0 ? (
              <View style={[styles.separator, { backgroundColor: color("border") }]} />
            ) : null}
            <MealRow meal={meal} hideNumbers={hideNumbers} />
          </Animated.View>
        ))}
      </Surface>
    </View>
  );
}

const styles = StyleSheet.create({
  titleRow: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
    gap: space.sm,
  },
  section: {
    paddingHorizontal: gutter,
    paddingTop: space.lg,
    gap: space.xs,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    paddingHorizontal: space.md,
    paddingVertical: space.md,
    minHeight: 72,
  },
  separator: {
    height: StyleSheet.hairlineWidth,
    marginStart: space.md + THUMB + space.md,
  },
  thumb: {
    width: THUMB,
    height: THUMB,
    borderRadius: radius.md,
    ...continuousCurve,
  },
  thumbEmpty: {
    alignItems: "center",
    justifyContent: "center",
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
  emptyActions: {
    flexDirection: "row",
    gap: space.sm,
    paddingTop: space.sm,
  },
  flex: {
    flex: 1,
  },
});
