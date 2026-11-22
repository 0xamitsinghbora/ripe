import { minTouch, radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { ChevronRightIcon, type LucideIcon } from "lucide-react-native";
import { I18nManager, StyleSheet, View } from "react-native";
import PressableScale from "./PressableScale";
import Text from "./Text";

type Props = {
  title: string;
  subtitle?: string;
  /** Leading icon, drawn in a small rounded fill tile. */
  icon?: LucideIcon;
  /** Trailing value text (e.g. "Dark", "2,140 kcal"). */
  value?: string;
  /** Custom trailing element (switch, checkmark, badge). Replaces chevron. */
  trailing?: React.ReactNode;
  /** Show a chevron. Defaults to true when `onPress` is set and no `trailing`. */
  chevron?: boolean;
  destructive?: boolean;
  onPress?: () => void;
};

/** One row inside a `ListSection`. Min 52dp tall. */
export default function ListRow({
  title,
  subtitle,
  icon: Icon,
  value,
  trailing,
  chevron,
  destructive,
  onPress,
}: Props) {
  const { color } = useColors();
  const showChevron = chevron ?? (!!onPress && !trailing);
  const titleTone = destructive ? "danger" : "text";

  const content = (
    <View style={styles.row}>
      {Icon ? (
        <View style={[styles.iconTile, { backgroundColor: color("fill") }]}>
          <Icon size={18} strokeWidth={1.75} color={color(destructive ? "danger" : "text")} />
        </View>
      ) : null}
      <View style={[styles.text, value ? styles.textWithValue : null]}>
        <Text variant="body" tone={titleTone} numberOfLines={1}>
          {title}
        </Text>
        {subtitle ? (
          <Text variant="subhead" tone="textSecondary" numberOfLines={2}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {value ? (
        <Text variant="body" tone="textSecondary" numeric numberOfLines={1} style={styles.value}>
          {value}
        </Text>
      ) : null}
      {trailing}
      {showChevron ? (
        <ChevronRightIcon
          size={18}
          color={color("textTertiary")}
          style={I18nManager.isRTL ? { transform: [{ scaleX: -1 }] } : undefined}
        />
      ) : null}
    </View>
  );

  if (!onPress) return content;

  return (
    <PressableScale onPress={onPress} scaleTo={0.985}>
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
  iconTile: {
    width: 32,
    height: 32,
    borderRadius: radius.sm,
    alignItems: "center",
    justifyContent: "center",
  },
  text: {
    flex: 1,
    gap: 2,
  },
  // With a trailing value the title keeps its width and the value truncates.
  textWithValue: {
    flex: 0,
    flexShrink: 0,
    maxWidth: "60%",
  },
  value: {
    flex: 1,
    textAlign: "right",
  },
});
