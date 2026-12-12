import { minTouch, space } from "@/lib/ui/tokens";
import { ChevronRightIcon, type LucideIcon } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import Icon from "./Icon";
import PressableScale from "./PressableScale";
import Text from "./Text";

type Props = {
  title: string;
  subtitle?: string;
  /** Leading icon, rendered directly on the row surface without a tile box. */
  icon?: LucideIcon;
  /** Trailing value text (e.g. "Dark", "2,140 kcal"). */
  value?: string;
  /** Allow long-press selection on the trailing value (useful for copyable stats/IDs). */
  selectableValue?: boolean;
  /** Custom trailing element (switch, checkmark, spinner). Replaces chevron. */
  trailing?: React.ReactNode;
  /** Show a chevron. Defaults to true when `onPress` is set and no `trailing`. */
  chevron?: boolean;
  destructive?: boolean;
  disabled?: boolean;
  /** Optional max line count for `subtitle`. Unset wraps naturally at large OS text sizes. */
  subtitleLines?: number;
  onPress?: () => void;
};

/** One row inside a `ListSection`. Min 52dp tall. */
export default function ListRow({
  title,
  subtitle,
  icon: LeadingIcon,
  value,
  selectableValue = false,
  trailing,
  chevron,
  destructive,
  disabled = false,
  subtitleLines,
  onPress,
}: Props) {
  const showChevron = chevron ?? (!!onPress && !trailing);
  const titleTone = destructive ? "danger" : "text";

  const content = (
    <View style={[styles.row, disabled ? styles.rowDisabled : null]}>
      {LeadingIcon ? (
        <View style={styles.iconSlot}>
          <Icon
            icon={LeadingIcon}
            size="md"
            tone={destructive ? "danger" : "textSecondary"}
          />
        </View>
      ) : null}
      <View style={[styles.text, value ? styles.textWithValue : null]}>
        <Text variant="body" tone={titleTone} numberOfLines={value ? 1 : 2} ellipsizeMode="tail">
          {title}
        </Text>
        {subtitle ? (
          <Text
            variant="subhead"
            tone="textSecondary"
            numberOfLines={subtitleLines}
            ellipsizeMode={subtitleLines ? "tail" : undefined}
          >
            {subtitle}
          </Text>
        ) : null}
      </View>
      {value ? (
        <Text
          variant="body"
          tone="textSecondary"
          numeric
          selectable={selectableValue}
          numberOfLines={1}
          ellipsizeMode="tail"
          style={styles.value}
        >
          {value}
        </Text>
      ) : null}
      {trailing}
      {showChevron ? (
        <Icon icon={ChevronRightIcon} size="sm" tone="textTertiary" flipRTL />
      ) : null}
    </View>
  );

  if (!onPress) return content;

  return (
    <PressableScale
      onPress={onPress}
      disabled={disabled}
      scaleTo={0.985}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
    >
      {content}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: Math.max(52, minTouch),
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
  },
  rowDisabled: {
    opacity: 0.55,
  },
  iconSlot: {
    width: 24,
    alignItems: "center",
    justifyContent: "center",
  },
  text: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  // With a trailing value the title keeps its width and the value truncates.
  textWithValue: {
    flex: 0,
    flexShrink: 1,
    maxWidth: "60%",
  },
  value: {
    flex: 1,
    minWidth: 0,
    textAlign: "right",
  },
});
