import { StyleSheet, View } from "react-native";
import type { LucideIcon } from "lucide-react-native";
import IconTile from "@/components/ui/IconTile";
import PressableRow from "@/components/ui/PressableRow";
import { ROW_INSET } from "@/components/ui/ListRow";
import Text from "@/components/ui/Text";
import { space, type FamilyKey } from "@/lib/ui/tokens";
import { formatInteger } from "@/shared/math";

type Props = {
  name: string;
  /** "1 bowl · 8:30" */
  meta?: string;
  calories: number;
  family: FamilyKey;
  icon: LucideIcon;
  onPress?: () => void;
  /** Holding the row. Give `actions` too, so it can be reached without holding. */
  onLongPress?: () => void;
  /** What holding the row offers, as screen reader actions. */
  actions?: readonly { key: string; label: string; onPress: () => void }[];
};

/** One food or meal in a list: icon tile, name with a detail line, and its calories. */
export default function FoodRow({ name, meta, calories, family, icon, onPress, onLongPress, actions }: Props) {
  const kcal = formatInteger(calories);
  const content = (
    <View style={styles.row}>
      <IconTile family={family} icon={icon} />
      <View style={styles.text}>
        <Text weight="600" numberOfLines={2}>
          {name}
        </Text>
        {meta ? (
          <Text variant="caption" tone="textSecondary" numberOfLines={2}>
            {meta}
          </Text>
        ) : null}
      </View>
      <Text weight="700" numeric>
        {kcal}
      </Text>
    </View>
  );
  const label = [name, meta, `${kcal} calories`].filter(Boolean).join(", ");
  if (!onPress) {
    return (
      <View accessible accessibilityLabel={label}>
        {content}
      </View>
    );
  }
  return (
    <PressableRow
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityActions={actions?.map(({ key, label: name }) => ({ name: key, label: name }))}
      onAccessibilityAction={({ nativeEvent }) => {
        actions?.find(({ key }) => key === nativeEvent.actionName)?.onPress();
      }}
      delayLongPress={350}
      onPress={onPress}
      onLongPress={onLongPress}
    >
      {content}
    </PressableRow>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: 56,
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    paddingVertical: space.md,
    paddingHorizontal: ROW_INSET,
  },
  text: { flex: 1, minWidth: 0, gap: 2 },
});
