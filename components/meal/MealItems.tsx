import { DimensionValue, StyleSheet, View } from "react-native";
import { useRouter } from "expo-router";
import { AlertCircleIcon } from "lucide-react-native";
import OilPill from "./OilPill";
import type { OilLevel } from "@/lib/food/oilLevel";
import type { MealItemReview } from "@/shared/domain";
import useColors from "@/lib/ui/useColors";
import PressableScale from "../ui/PressableScale";
import Surface from "../ui/Surface";
import Text from "../ui/Text";
import WithSkeleton from "../ui/WithSkeleton";
import { radius, space } from "@/lib/ui/tokens";
import { useTranslation } from "@/lib/i18n";
import { formatAmount } from "@/lib/food/formatAmount";

type Item = {
  id: string;
  name: string;
  calories: number;
  grams: number;
  /** Why this food needs a glance (photo model unsure, or portion out of range). */
  review?: MealItemReview;
  /** Set for oil-heavy dishes: the one-tap oil pill shows under the row. */
  oil?: OilLevel;
  /** Where the food is on the photo (ISS-054), for the outline over it. */
  box?: [number, number, number, number];
};

type Props = {
  loading: boolean;
  items?: Item[];
  /** Leave out each food's calories (eating-disorder safety gate). */
  hideCalories?: boolean;
};

const placeholderRows = 4;
const nameSkeletonWidths: DimensionValue[] = ["75%", "60%", "70%", "55%"];

/**
 * Cal AI ingredient list: one rounded row per item, name · kcal, amount in the
 * food's own unit. A food to check is outlined with a short reason
 * (ISS-038); an oil-heavy dish gets the oil pill under its row (ISS-040).
 */
export default function MealItems({
  items = [],
  loading,
  hideCalories = false,
}: Props) {
  const { t } = useTranslation();
  const router = useRouter();
  const { color } = useColors();
  const count = loading
    ? Math.max(items.length, placeholderRows)
    : items.length;

  return (
    <View style={styles.section}>
      <Text variant="title2">{t("meal.ingredients")}</Text>
      <View style={styles.list}>
        {Array.from({ length: count }).map((_, i) => {
          const item: Item | undefined = items.at(i);
          const key = item
            ? `ingredient-${item.id}`
            : `ingredient-skeleton-${i}`;
          const nameWidth = nameSkeletonWidths[i % nameSkeletonWidths.length];

          const review = loading ? undefined : item?.review;
          const showOil = !loading && !hideCalories && item?.oil !== undefined;
          return (
            <View key={key} style={styles.item}>
              <PressableScale
                scaleTo={0.985}
                disabled={loading || !item}
                onPress={() => {
                  if (!item) return;
                  router.push({
                    pathname: "/app/(mealItem)/mealItem",
                    params: { mealItemId: item.id },
                  });
                }}
              >
                <Surface
                  padding="none"
                  style={[
                    styles.row,
                    review
                      ? { borderWidth: 1.5, borderColor: color("warning") }
                      : null,
                  ]}
                >
                  <WithSkeleton
                    loading={loading}
                    containerStyle={styles.left}
                    skeletonStyle={{
                      height: 14,
                      width: nameWidth,
                      borderRadius: radius.sm,
                    }}
                  >
                    <Text variant="body" numberOfLines={1} style={styles.name}>
                      {item?.name}
                      {hideCalories ? null : (
                        <Text variant="subhead" tone="textSecondary">
                          {"  ·  "}
                          {Math.round(item?.calories ?? 0)} kcal
                        </Text>
                      )}
                    </Text>
                  </WithSkeleton>
                  <WithSkeleton
                    loading={loading}
                    skeletonStyle={{
                      height: 14,
                      width: 36,
                      borderRadius: radius.sm,
                    }}
                  >
                    <Text variant="subhead" tone="textSecondary" numeric>
                      {item ? formatAmount(item.name, item.grams, t) : ""}
                    </Text>
                  </WithSkeleton>
                </Surface>
              </PressableScale>
              {review ? (
                <View style={styles.review} accessibilityRole="alert">
                  <AlertCircleIcon size={14} color={color("warning")} />
                  <Text variant="caption" tone="textSecondary">
                    {t(`meal.review.${review}`)}
                  </Text>
                </View>
              ) : null}
              {showOil && item.oil ? (
                <View style={styles.oil}>
                  <OilPill itemId={item.id} level={item.oil} />
                </View>
              ) : null}
            </View>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: space.md,
  },
  list: {
    gap: space.sm,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space.lg,
    paddingHorizontal: space.lg,
    paddingVertical: space.lg,
    borderRadius: radius.md,
  },
  left: {
    flex: 1,
  },
  item: {
    gap: space.xs,
  },
  review: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
    paddingHorizontal: space.sm,
  },
  oil: {
    paddingHorizontal: space.xs,
  },
  name: {
    flexShrink: 1,
  },
});
