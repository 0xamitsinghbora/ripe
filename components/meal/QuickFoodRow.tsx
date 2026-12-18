import { StyleSheet, View } from "react-native";
import { XIcon, type LucideIcon } from "lucide-react-native";
import PressableScale from "@/components/ui/PressableScale";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import type { Macros } from "@/shared/domain";
import { continuousCurve, radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";

export function formatMacroLine(m: Macros | undefined): string {
  if (!m) return "";
  return `${Math.round(m.calories)} kcal · ${Math.round(m.protein)}g P · ${Math.round(m.carbs)}g C · ${Math.round(m.fat)}g F`;
}

type Props = {
  Icon: LucideIcon;
  title: string;
  subtitle: string;
  detail?: string;
  onPress: () => void;
  /** Either a custom trailing node (e.g. AlertDialog trigger) or an inline remove button. */
  trailing?: React.ReactNode;
  onRemove?: () => void;
  removeLabel?: string;
  disabled?: boolean;
  label: string;
};

/** Shared 1-tap food / recipe card row used by QuickLogList and RecipeList. */
export default function QuickFoodRow({
  Icon,
  title,
  subtitle,
  detail,
  onPress,
  trailing,
  onRemove,
  removeLabel,
  disabled,
  label,
}: Props) {
  const { color } = useColors();
  return (
    <Surface padding="none" style={styles.row}>
      <PressableScale
        style={styles.main}
        scaleTo={0.985}
        disabled={disabled}
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={label}
      >
        <View style={[styles.iconTile, continuousCurve, { backgroundColor: color("diet", 0.16) }]}>
          <Icon size={18} strokeWidth={2.25} color={color("diet")} />
        </View>
        <View style={styles.flex}>
          <Text variant="headline" numberOfLines={1}>
            {title}
          </Text>
          <Text variant="caption" tone="textSecondary" numeric>
            {subtitle}
          </Text>
          {detail ? (
            <Text variant="caption" tone="textTertiary" numberOfLines={1}>
              {detail}
            </Text>
          ) : null}
        </View>
      </PressableScale>
      {trailing}
      {!trailing && onRemove ? (
        <PressableScale
          hitSlop={8}
          style={styles.remove}
          onPress={onRemove}
          accessibilityRole="button"
          accessibilityLabel={removeLabel}
        >
          <XIcon size={18} strokeWidth={1.75} color={color("textTertiary")} />
        </PressableScale>
      ) : null}
    </Surface>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    overflow: "hidden",
  },
  main: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    padding: space.md,
  },
  iconTile: {
    width: 36,
    height: 36,
    borderRadius: radius.sm,
    alignItems: "center",
    justifyContent: "center",
  },
  remove: {
    padding: space.md,
  },
  flex: {
    flex: 1,
  },
});
