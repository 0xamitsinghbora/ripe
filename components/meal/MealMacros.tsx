import { StyleSheet, View } from "react-native";
import Surface from "../ui/Surface";
import Text from "../ui/Text";
import WithSkeleton from "../ui/WithSkeleton";
import { Macros } from "@/shared/domain";
import { continuousCurve, gutter, radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";

type Props = {
  loading: boolean;
  macros?: Macros;
};

/**
 * A meal's numbers as one bento block: calories large (editorial serif display),
 * a proportional macro breakdown bar, then protein · carbs · fat in the same
 * semantic colors as the Today screen.
 */
export default function MealMacros({ loading, macros }: Props) {
  const { color } = useColors();
  const protein = macros?.protein ?? 0;
  const carbs = macros?.carbs ?? 0;
  const fat = macros?.fat ?? 0;

  const items = [
    { key: "protein", label: "Protein", tint: color("protein"), value: protein, kcal: protein * 4 },
    { key: "carbs", label: "Carbs", tint: color("carbs"), value: carbs, kcal: carbs * 4 },
    { key: "fat", label: "Fat", tint: color("fat"), value: fat, kcal: fat * 9 },
  ];
  const macroKcal = items.reduce((sum, item) => sum + item.kcal, 0);

  return (
    <View style={styles.container}>
      <Surface style={styles.card}>
        <View style={styles.headerRow}>
          <View style={[styles.dietPill, continuousCurve, { backgroundColor: color("diet", 0.16) }]}>
            <Text variant="overline" tone="diet">
              Meal nutrition
            </Text>
          </View>
        </View>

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

        <View style={[styles.macroTrack, { backgroundColor: color("fill") }]}>
          {!loading && macroKcal > 0
            ? items
                .filter((i) => i.kcal > 0)
                .map((i) => (
                  <View
                    key={i.key}
                    style={{
                      width: `${(i.kcal / macroKcal) * 100}%`,
                      backgroundColor: i.tint,
                    }}
                  />
                ))
            : null}
        </View>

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
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  dietPill: {
    paddingHorizontal: space.sm,
    paddingVertical: 3,
    borderRadius: radius.sm,
  },
  calories: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: space.xs,
  },
  macroTrack: {
    height: 6,
    borderRadius: radius.full,
    overflow: "hidden",
    flexDirection: "row",
    gap: 2,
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
