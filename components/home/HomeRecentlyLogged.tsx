import { Href, useRouter } from "expo-router";
import { AlertCircleIcon, UtensilsIcon } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import Animated from "react-native-reanimated";
import CalorieIcon from "../icons/macros/CalorieIcon";
import CarbIcon from "../icons/macros/CarbIcon";
import FatIcon from "../icons/macros/FatIcon";
import ProteinIcon from "../icons/macros/ProteinIcon";
import PressableScale from "../ui/PressableScale";
import SafeArea from "../ui/SafeArea";
import Skeleton from "../ui/Skeleton";
import Surface from "../ui/Surface";
import Text from "../ui/Text";
import { Toast } from "../ui/Toast";
import MealImage from "../meal/MealImage";
import { retryMealPhoto } from "@/lib/meal/analyzeMeal";
import { isPaymentRequired } from "@/lib/subscription/subscription";
import { Meal } from "@/lib/db/types";
import { formatTime } from "@/lib/units/temporal";
import { radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { listEntering, listExiting, listLayout } from "@/lib/ui/motion";
import { useTranslation } from "@/lib/i18n";

const THUMB = 88;

function MealThumb({ meal }: { meal: Meal }) {
  const { color } = useColors();
  if (meal.photoUri || meal.photoId) {
    return (
      <MealImage
        photoUri={meal.photoUri}
        photoId={meal.photoId}
        style={styles.thumb}
        contentFit="cover"
        transition={150}
      />
    );
  }
  return (
    <View style={[styles.thumb, styles.thumbEmpty, { backgroundColor: color("fill") }]}>
      <UtensilsIcon size={24} strokeWidth={1.75} color={color("textTertiary")} />
    </View>
  );
}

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

/** Cal AI meal row: photo, name, calories, macro chips, time. */
function MealRow({ meal }: { meal: Meal }) {
  const { t } = useTranslation();
  const router = useRouter();
  const { color } = useColors();
  const analysing = meal.status === "pending" || meal.status === "processing";
  const failed = meal.status === "error";

  return (
    <PressableScale
      scaleTo={0.98}
      onPress={() => {
        // A photo that failed to analyse (usually: taken offline) is retried in place.
        if (failed && meal.photoUri) {
          retryMealPhoto(meal.id).catch((error: unknown) => {
            if (isPaymentRequired(error)) {
              router.push("/app/paywall?source=photo_limit" as Href);
              return;
            }
            Toast.show({ text: t("home.analyseFailed"), variant: "error" });
          });
          return;
        }
        router.push({ pathname: "/app/(meal)/meal", params: { mealId: meal.id } });
      }}
    >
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
            <View style={styles.inline}>
              <AlertCircleIcon size={14} color={color("danger")} />
              <Text variant="caption" tone="danger">
                {t("home.analyseFailed")}
              </Text>
            </View>
          ) : (
            <>
              <View style={styles.inline}>
                <CalorieIcon size={15} strokeWidth={2.25} color={color("text")} />
                <Text variant="subhead" numeric style={styles.kcal}>
                  {Math.round(meal.totalMacros?.calories ?? 0).toLocaleString()} calories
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
    </PressableScale>
  );
}

type Props = {
  meals: Meal[];
};

export default function HomeRecentlyLogged({ meals }: Props) {
  const { t } = useTranslation();
  const { color } = useColors();
  const visible = meals.filter((m) => m.status !== "deleted");

  return (
    <SafeArea edges={["left", "right"]} style={styles.section}>
      <Text variant="title2" style={styles.heading}>
        {t("home.recentlyLogged")}
      </Text>
      {visible.length === 0 ? (
        <Surface style={styles.empty}>
          <View style={[styles.emptyArt, { backgroundColor: color("fill") }]}>
            <View style={[styles.emptyDot, { backgroundColor: color("surface") }]}>
              <UtensilsIcon size={18} strokeWidth={1.75} color={color("textSecondary")} />
            </View>
            <View style={styles.emptyLines}>
              <View style={[styles.emptyLine, { width: "70%", backgroundColor: color("border") }]} />
              <View style={[styles.emptyLine, { width: "45%", backgroundColor: color("border") }]} />
            </View>
          </View>
          <Text variant="subhead" tone="textSecondary" style={styles.center}>
            {t("home.emptyDay")}
          </Text>
        </Surface>
      ) : (
        <View style={styles.list}>
          {visible.map((meal) => (
            <Animated.View key={meal.id} entering={listEntering} exiting={listExiting} layout={listLayout}>
              <MealRow meal={meal} />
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
  kcal: {
    fontWeight: "600",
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
  empty: {
    alignItems: "center",
    gap: space.lg,
    paddingVertical: space.xl,
  },
  emptyArt: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    width: "70%",
    padding: space.md,
    borderRadius: radius.md,
  },
  emptyDot: {
    width: 40,
    height: 40,
    borderRadius: radius.sm,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyLines: {
    flex: 1,
    gap: space.sm,
  },
  emptyLine: {
    height: 8,
    borderRadius: radius.full,
  },
  center: {
    textAlign: "center",
  },
});
