import { StyleSheet, View } from "react-native";
import Surface from "../ui/Surface";
import Text from "../ui/Text";
import WithSkeleton from "../ui/WithSkeleton";
import { MacrosType } from "@/lib/db/types";
import { gutter, radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { useTranslation } from "@/lib/i18n";

type Props = {
  loading: boolean;
  macros?: MacrosType;
};

/**
 * A meal's numbers as one block: calories large, then protein · carbs · fat
 * in the same order and colours as the Today screen.
 */
export default function MealMacros({ loading, macros }: Props) {
  const { t } = useTranslation();
  const { color } = useColors();
  const items = [
    { key: "protein", label: t("nutrition.protein"), tint: color("protein"), value: macros?.protein ?? 0 },
    { key: "carbs", label: t("nutrition.carbs"), tint: color("carbs"), value: macros?.carbs ?? 0 },
    { key: "fat", label: t("nutrition.fat"), tint: color("fat"), value: macros?.fat ?? 0 },
  ];

  return (
    <View style={styles.container}>
      <Surface style={styles.card}>
        <WithSkeleton loading={loading} skeletonStyle={styles.skeletonBig}>
          <View style={styles.calories} accessible accessibilityLabel={`${Math.round(macros?.calories ?? 0)} kcal`}>
            <Text variant="display" numeric>
              {Math.round(macros?.calories ?? 0).toLocaleString()}
            </Text>
            <Text variant="headline" tone="textTertiary">
              kcal
            </Text>
          </View>
        </WithSkeleton>
        <View style={[styles.divider, { backgroundColor: color("border") }]} />
        <View style={styles.row}>
          {items.map((item) => (
            <View
              key={item.key}
              style={styles.item}
              accessible
              accessibilityLabel={`${item.label} ${Math.round(item.value)}g`}
            >
              <View style={styles.labelRow}>
                <View style={[styles.dot, { backgroundColor: item.tint }]} />
                <Text variant="caption" tone="textSecondary" numberOfLines={1}>
                  {item.label}
                </Text>
              </View>
              <WithSkeleton loading={loading} skeletonStyle={styles.skeletonSmall}>
                <Text variant="title2" numeric>
                  {Math.round(item.value)}
                  <Text variant="subhead" tone="textTertiary">
                    g
                  </Text>
                </Text>
              </WithSkeleton>
            </View>
          ))}
        </View>
      </Surface>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: gutter,
  },
  card: {
    gap: space.md,
  },
  calories: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: space.xs,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
  },
  row: {
    flexDirection: "row",
    gap: space.md,
  },
  item: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  labelRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: radius.full,
  },
  skeletonBig: {
    height: 52,
    width: 140,
    borderRadius: radius.sm,
  },
  skeletonSmall: {
    height: 28,
    width: 56,
    borderRadius: radius.sm,
  },
});
