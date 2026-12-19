import type { LucideIcon } from "lucide-react-native";
import { Modal, Platform, Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import Animated, { FadeIn, ZoomIn } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { duration, radius, shadowFor, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import PressableRow from "./PressableRow";
import Surface from "./Surface";
import Text from "./Text";

export type RowAction = {
  /** Also the action's name for screen readers on the row itself. */
  key: string;
  label: string;
  icon: LucideIcon;
  onPress: () => void;
};

export type RowRect = { x: number; y: number; width: number; height: number };

type Props = {
  /** Where the held row is on the window. Null: closed. */
  rect: RowRect | null;
  actions: readonly RowAction[];
  onClose: () => void;
  /** The row again, drawn lifted over the dimmed screen. */
  children: React.ReactNode;
};

const ITEM_HEIGHT = 48;
const GAP = 10;

/** Held-row menu: the row lifts, the rest dims, and its actions open under it (above, near the bottom). */
export default function RowMenu({ rect, actions, onClose, children }: Props) {
  const { color, scheme } = useColors();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  if (!rect) return null;
  // Android measures from under the status bar; the menu's own window starts at the top of the screen.
  const rowTop = rect.y + (Platform.OS === "android" ? insets.top : 0);

  const menuHeight = actions.length * ITEM_HEIGHT;
  const fitsBelow = rowTop + rect.height + GAP + menuHeight < height - insets.bottom;
  const top = fitsBelow ? rowTop + rect.height + GAP : Math.max(insets.top, rowTop - GAP - menuHeight);

  return (
    <Modal transparent statusBarTranslucent navigationBarTranslucent visible animationType="none" onRequestClose={onClose}>
      <Animated.View entering={FadeIn.duration(duration.fast)} style={StyleSheet.absoluteFill}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close menu"
          onPress={onClose}
          style={[StyleSheet.absoluteFill, { backgroundColor: color("black", 0.28) }]}
        />
      </Animated.View>
      <Animated.View
        entering={ZoomIn.duration(duration.fast).withInitialValues({ transform: [{ scale: 0.98 }] })}
        pointerEvents="none"
        style={[styles.placed, { top: rowTop, left: rect.x, width: rect.width }]}
      >
        <View style={[styles.lifted, { backgroundColor: color("surface"), boxShadow: shadowFor("float", scheme) }]}>
          {children}
        </View>
      </Animated.View>
      <Animated.View
        entering={FadeIn.duration(duration.fast)}
        accessibilityViewIsModal
        style={[styles.placed, styles.menu, { top, left: rect.x }]}
      >
        <Surface padding="none" style={{ boxShadow: shadowFor("float", scheme) }}>
          {actions.map(({ key, label, icon: Glyph, onPress }, i) => (
            <View key={key}>
              {i > 0 ? <View style={[styles.line, { backgroundColor: color("border") }]} /> : null}
              <PressableRow
                accessibilityRole="menuitem"
                accessibilityLabel={label}
                onPress={() => {
                  onClose();
                  onPress();
                }}
                style={styles.item}
              >
                <Glyph size={18} color={color("text")} />
                <Text variant="subhead" weight="600">
                  {label}
                </Text>
              </PressableRow>
            </View>
          ))}
        </Surface>
      </Animated.View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  placed: { position: "absolute" },
  lifted: { borderRadius: radius.md, overflow: "hidden", transform: [{ scale: 1.02 }] },
  menu: { width: 250 },
  item: { minHeight: ITEM_HEIGHT, flexDirection: "row", alignItems: "center", gap: space.md, paddingHorizontal: space.lg },
  line: { height: StyleSheet.hairlineWidth },
});
