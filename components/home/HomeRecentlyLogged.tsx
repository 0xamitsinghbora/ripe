import { memo, useState } from "react";
import { Href, useRouter } from "expo-router";
import { AlertCircleIcon, Trash2Icon, UtensilsIcon } from "lucide-react-native";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import Animated from "react-native-reanimated";
import CalorieIcon from "../icons/macros/CalorieIcon";
import CarbIcon from "../icons/macros/CarbIcon";
import FatIcon from "../icons/macros/FatIcon";
import ProteinIcon from "../icons/macros/ProteinIcon";
import Button from "../ui/Button";
import PressableScale from "../ui/PressableScale";
import SafeArea from "../ui/SafeArea";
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
import { radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { listEntering, listExiting, listLayout } from "@/lib/ui/motion";
import { useTranslation } from "@/lib/i18n";

const THUMB = 88;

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
      <UtensilsIcon size={24} strokeWidth={1.75} color={color("textTertiary")} />
    </View>
  );
});

function MacroChip({ Icon, value, tint }: { Icon: typeof CarbIcon; value: number; tint: string }) {
  return (
    <View style={styles.chip}>
      <Icon size={13} strokeWidth={2.25} color={tint} />
      <Text variant="caption" tone="textSecondary" numeric>
        {Math.round(value)}g
      </Text>
    </View>
  );
}

/** Meal row: photo, name, calories, macro chips, time. */
const MealRow = memo(function MealRow({ meal, hideNumbers }: { meal: Meal; hideNumbers: boolean }) {
  const { t } = useTranslation();
  const router = useRouter();
  const { color } = useColors();
  const [retrying, setRetrying] = useState(false);
  const analysing = meal.status === "pending" || meal.status === "processing";
  const failed = meal.status === "error";

  const handleRetry = () => {
    if (!meal.photoUri || retrying) return;
    setRetrying(true);
    retryMealPhoto(meal.id)
      .catch((error: unknown) => {
        if (isPaymentRequired(error)) {
          router.push("/app/paywall?source=photo_limit" as Href);
          return;
        }
        Toast.show({ text: t(isNotFood(error) ? "meal.notFood" : "home.analyseFailed"), variant: "error" });
      })
      .finally(() => {
        setRetrying(false);
      });
  };

  const rowContent = (
    <Surface padding="none" style={styles.row}>
      <MealThumb meal={meal} />
      <View style={styles.body}>
        <View style={styles.titleRow}>
          {analysing ? (
            <Text variant="subhead" style={styles.name} numberOfLines={1}>
              {t("home.analysing")}
            </Text>
          ) : (
            <Text variant="subhead" style={styles.name} numberOfLines={2}>
              {meal.name ?? t("home.untitled")}
            </Text>
          )}
          <View style={[styles.time, { backgroundColor: color("fill") }]}>
            <Text variant="caption" tone="textSecondary" numeric>
              {formatTime(meal.createdAt)}
            </Text>
          </View>
        </View>

        {analysing ? (
          <View style={styles.skeletons}>
            <Skeleton style={{ height: 10, width: "80%", borderRadius: radius.full }} />
            <Skeleton style={{ height: 10, width: "55%", borderRadius: radius.full }} />
          </View>
        ) : failed ? (
          <View style={styles.failedBlock}>
            <View style={styles.inline}>
              <AlertCircleIcon size={14} color={color("danger")} />
              <Text variant="caption" tone="danger">
                {t("home.analyseFailed")}
              </Text>
            </View>
            <View style={styles.failedActions}>
              {meal.photoUri ? (
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={retrying}
                  onPress={handleRetry}
                  accessibilityLabel={t("meal.retryAnalysis")}
                >
                  {retrying ? (
                    <ActivityIndicator size="small" color={color("text")} />
                  ) : (
                    t("meal.retryAnalysis")
                  )}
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
                <Trash2Icon size={15} color={color("danger")} />
              </Button>
            </View>
          </View>
        ) : hideNumbers ? null : (
          <>
            <View style={styles.inline}>
              <CalorieIcon size={14} strokeWidth={1.75} color={color("textSecondary")} />
              <Text variant="subhead" weight="500" numeric>
                {Math.round(meal.totalMacros?.calories ?? 0).toLocaleString()} kcal
              </Text>
            </View>
            <View style={styles.chips}>
              <MacroChip Icon={ProteinIcon} value={meal.totalMacros?.protein ?? 0} tint={color("protein")} />
              <MacroChip Icon={CarbIcon} value={meal.totalMacros?.carbs ?? 0} tint={color("carbs")} />
              <MacroChip Icon={FatIcon} value={meal.totalMacros?.fat ?? 0} tint={color("fat")} />
            </View>
          </>
        )}
      </View>
    </Surface>
  );

  if (failed) return rowContent;

  const title = meal.name ?? t("home.untitled");
  const timeText = formatTime(meal.createdAt);
  const macros = meal.totalMacros;
  const a11yLabel = analysing
    ? t("home.analysing")
    : hideNumbers || !macros
      ? `${title}, ${timeText}`
      : `${title}, ${timeText}, ${Math.round(macros.calories)} kcal, ${Math.round(macros.protein)}g P, ${Math.round(macros.carbs)}g C, ${Math.round(macros.fat)}g F`;

  return (
    <PressableScale
      feedback="light"
      scaleTo={0.98}
      accessibilityRole="button"
      accessibilityLabel={a11yLabel}
      onPress={() => {
        router.push({ pathname: "/app/(meal)/meal", params: { mealId: meal.id } });
      }}
    >
      {rowContent}
    </PressableScale>
  );
});

type Props = {
  meals: Meal[];
  /** No calories or macros on the rows (eating-disorder safety gate). */
  hideNumbers?: boolean;
};

export default function HomeRecentlyLogged({ meals, hideNumbers = false }: Props) {
  const { t } = useTranslation();
  const router = useRouter();
  const { color } = useColors();
  const visible = meals.filter((m) => m.status !== "deleted");

  return (
    <SafeArea edges={["left", "right"]} style={styles.section}>
      <Text variant="headline" tone="textSecondary" style={styles.heading}>
        {t("home.recentlyLogged")}
      </Text>
      {visible.length === 0 ? (
        <Surface style={styles.empty}>
          <UtensilsIcon size={20} strokeWidth={1.5} color={color("textTertiary")} />
          <Text variant="subhead" tone="textSecondary" style={styles.center}>
            {t("home.emptyDay")}
          </Text>
          <Button
            size="sm"
            variant="secondary"
            onPress={() => {
              router.push("/app/(add)/camera");
            }}
          >
            {t("addMenu.scanFood")}
          </Button>
        </Surface>
      ) : (
        <View style={styles.list}>
          {visible.map((meal) => (
            <Animated.View key={meal.id} entering={listEntering} exiting={listExiting} layout={listLayout}>
              <MealRow meal={meal} hideNumbers={hideNumbers} />
            </Animated.View>
          ))}
        </View>
      )}
    </SafeArea>
  );
}

const styles = StyleSheet.create({
  section: {
    flex: 0,
    backgroundColor: "transparent",
    paddingTop: space.xl,
  },
  heading: {
    paddingBottom: space.md,
  },
  list: {
    gap: space.sm,
  },
  row: {
    flexDirection: "row",
    alignItems: "stretch",
  },
  thumb: {
    width: THUMB,
    minHeight: THUMB,
    borderTopLeftRadius: radius.lg,
    borderBottomLeftRadius: radius.lg,
  },
  thumbEmpty: {
    alignItems: "center",
    justifyContent: "center",
  },
  body: {
    flex: 1,
    padding: space.md,
    gap: space.sm,
    justifyContent: "center",
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: space.sm,
  },
  name: {
    flex: 1,
    fontWeight: "600",
  },
  time: {
    paddingHorizontal: space.sm,
    paddingVertical: 2,
    borderRadius: radius.full,
  },
  inline: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
  },
  chips: {
    flexDirection: "row",
    gap: space.md,
  },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
  },
  skeletons: {
    gap: space.sm,
  },
  failedBlock: {
    gap: space.sm,
  },
  failedActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
  },
  deleteBtn: {
    paddingHorizontal: space.sm,
  },
  empty: {
    alignItems: "center",
    gap: space.md,
    paddingVertical: space.xl,
  },
  center: {
    textAlign: "center",
  },
});
