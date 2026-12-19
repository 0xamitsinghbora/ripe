import { ChevronRightIcon, type LucideIcon } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import { space, type FamilyKey } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import IconTile from "./IconTile";
import PressableRow from "./PressableRow";
import Text from "./Text";

type Props = {
  family: FamilyKey | "neutral";
  icon: LucideIcon;
  title: string;
  subtitle?: string;
  onPress: () => void;
};

/** A row in a ListSection that opens something, led by a coloured tile. */
export default function TileRow({ family, icon, title, subtitle, onPress }: Props) {
  const { color } = useColors();
  return (
    <PressableRow
      accessibilityRole="button"
      accessibilityLabel={subtitle ? `${title}, ${subtitle}` : title}
      onPress={onPress}
      style={styles.row}
    >
      <IconTile family={family} icon={icon} size={40} />
      <View style={styles.text}>
        <Text weight="600" numberOfLines={2}>
          {title}
        </Text>
        {subtitle ? (
          <Text variant="caption" tone="textSecondary" numberOfLines={2}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      <ChevronRightIcon size={18} color={color("textTertiary")} />
    </PressableRow>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: 64, flexDirection: "row", alignItems: "center", gap: space.md, padding: space.md, paddingEnd: space.lg },
  text: { flex: 1, minWidth: 0, gap: 2 },
});
