import { DimensionValue, StyleSheet, View } from "react-native";
import { useRouter } from "expo-router";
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
};

type Props = {
  loading: boolean;
  items?: Item[];
};

const placeholderRows = 4;
const nameSkeletonWidths: DimensionValue[] = ["75%", "60%", "70%", "55%"];

/** Cal AI ingredient list: one rounded row per item, name · kcal, amount in the food's own unit. */
export default function MealItems({ items = [], loading }: Props) {
  const { t } = useTranslation();
  const router = useRouter();
  const count = loading ? Math.max(items.length, placeholderRows) : items.length;

  return (
    <View style={styles.section}>
      <Text variant="title2">{t("meal.ingredients")}</Text>
      <View style={styles.list}>
        {Array.from({ length: count }).map((_, i) => {
          const item: Item | undefined = items.at(i);
          const key = item ? `ingredient-${item.id}` : `ingredient-skeleton-${i}`;
          const nameWidth = nameSkeletonWidths[i % nameSkeletonWidths.length];

          return (
            <PressableScale
              key={key}
              scaleTo={0.985}
              disabled={loading || !item}
              onPress={() => {
                if (!item) return;
                router.push({ pathname: "/app/(mealItem)/mealItem", params: { mealItemId: item.id } });
              }}
            >
              <Surface padding="none" style={styles.row}>
                <WithSkeleton
                  loading={loading}
                  containerStyle={styles.left}
                  skeletonStyle={{ height: 14, width: nameWidth, borderRadius: radius.sm }}
                >
                  <Text variant="body" numberOfLines={1} style={styles.name}>
                    {item?.name}
                    <Text variant="subhead" tone="textSecondary">
                      {"  ·  "}
                      {Math.round(item?.calories ?? 0)} cal
                    </Text>
                  </Text>
                </WithSkeleton>
                <WithSkeleton
                  loading={loading}
                  skeletonStyle={{ height: 14, width: 36, borderRadius: radius.sm }}
                >
                  <Text variant="subhead" tone="textSecondary" numeric>
                    {item ? formatAmount(item.name, item.grams, t) : ""}
                  </Text>
                </WithSkeleton>
              </Surface>
            </PressableScale>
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
  name: {
    flexShrink: 1,
  },
});
