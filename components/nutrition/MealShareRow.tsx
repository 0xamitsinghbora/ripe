import { StyleSheet, View } from "react-native";
import { mealSlot } from "@/components/meal/mealSlot";
import IconTile from "@/components/ui/IconTile";
import PressableRow from "@/components/ui/PressableRow";
import Text from "@/components/ui/Text";
import { mealTypeLabel } from "@/lib/meal/mealTypes";
import { radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import type { Meal } from "@/shared/domain";
import { formatInteger } from "@/shared/math";

type Props = {
  meal: Meal;
  /** Against the day's biggest meal, 0 to 1. */
  ratio: number;
  rollover: number;
  onPress: () => void;
};

/** One meal of the day, with a bar as long as its share. */
export default function MealShareRow({ meal, ratio, rollover, onPress }: Props) {
  const { color } = useColors();
  const look = mealSlot(meal.mealType);
  const slot = mealTypeLabel(meal.mealType ?? "snack", rollover);
  const kcal = formatInteger(meal.totalMacros?.calories ?? 0);
  return (
    <PressableRow
      accessibilityRole="button"
      accessibilityLabel={`${slot}, ${meal.name ?? ""}, ${kcal} calories`}
      onPress={onPress}
      style={styles.row}
    >
      <IconTile family={look.family} icon={look.icon} />
      <View style={styles.middle}>
        <Text weight="600" numberOfLines={2}>
          {meal.name ? `${slot} · ${meal.name}` : slot}
        </Text>
        <View style={[styles.bar, { width: `${Math.max(3, ratio * 100)}%`, backgroundColor: color("chartBar") }]} />
      </View>
      <Text weight="700" numeric>
        {kcal}
      </Text>
    </PressableRow>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: 64, flexDirection: "row", alignItems: "center", gap: space.md, padding: space.md, paddingEnd: space.lg },
  middle: { flex: 1, minWidth: 0, gap: 6 },
  bar: { height: 8, borderRadius: radius.full },
});
