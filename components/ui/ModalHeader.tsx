import { ChevronLeftIcon, XIcon } from "lucide-react-native";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { minTouch, radius, shadowFor, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import PressableScale from "./PressableScale";
import Text from "./Text";

type Props = {
  title: string;
  /** Goes back or closes. Leave out for a screen with nowhere to go back to. */
  onClose?: () => void;
  /** `back` for inner screens, `close` for modals and sheets. */
  kind?: "close" | "back";
  right?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
};

/** The top bar of every inner screen and modal: a round back or close button, a centred title, one action. */
export default function ModalHeader({ title, onClose, kind = "close", right, style }: Props) {
  const { color, scheme } = useColors();
  const Glyph = kind === "back" ? ChevronLeftIcon : XIcon;
  return (
    <View style={[styles.header, style]}>
      <View style={styles.side}>
        {onClose ? (
          <PressableScale
            hitSlop={space.xs}
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel={kind === "back" ? "Back" : "Close"}
            style={[styles.button, { backgroundColor: color("surface"), boxShadow: shadowFor("card", scheme) }]}
          >
            <Glyph size={20} strokeWidth={2.25} color={color("text")} />
          </PressableScale>
        ) : null}
      </View>
      {/* Two lines, so a long title is still whole at large text sizes. */}
      <Text variant="headline" accessibilityRole="header" numberOfLines={2} style={styles.title}>
        {title}
      </Text>
      <View style={[styles.side, styles.right]}>{right}</View>
    </View>
  );
}

const BUTTON = 44;

const styles = StyleSheet.create({
  header: { minHeight: minTouch, flexDirection: "row", alignItems: "center", gap: space.sm },
  // Both sides take the same room, so the title stays in the middle.
  side: { minWidth: BUTTON, flexShrink: 0 },
  right: { alignItems: "flex-end" },
  button: {
    width: BUTTON,
    height: BUTTON,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
  },
  title: { flex: 1, minWidth: 0, textAlign: "center" },
});
