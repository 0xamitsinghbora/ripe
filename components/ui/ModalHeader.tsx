import { XIcon } from "lucide-react-native";
import { StyleSheet, View, type ViewStyle } from "react-native";
import PressableScale from "./PressableScale";
import Text from "./Text";
import { minTouch, radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";

type Props = {
  title: string;
  onClose: () => void;
  /** Render the close button in a circular fill chip (sheet/pageSheet style). */
  pillClose?: boolean;
  right?: React.ReactNode;
  style?: ViewStyle;
};

/** Consistent modal/sheet header row with title and close button. */
export default function ModalHeader({ title, onClose, pillClose = false, right, style }: Props) {
  const { color } = useColors();
  return (
    <View style={[styles.header, style]}>
      <Text variant="title2" style={styles.title} numberOfLines={1}>
        {title}
      </Text>
      {right}
      <PressableScale
        hitSlop={8}
        onPress={onClose}
        accessibilityRole="button"
        accessibilityLabel="Close"
        style={pillClose ? [styles.pillClose, { backgroundColor: color("fill") }] : undefined}
      >
        <XIcon size={pillClose ? 18 : 22} color={pillClose ? color("textSecondary") : color("text")} />
      </PressableScale>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
  },
  title: {
    flex: 1,
  },
  pillClose: {
    width: minTouch - 8,
    height: minTouch - 8,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
  },
});
