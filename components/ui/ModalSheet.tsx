import { useEffect, useState } from "react";
import {
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { scheduleOnRN } from "react-native-worklets";
import { radius, shadows, space, spring } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import useKeyboardHeight from "@/lib/ui/useKeyboardHeight";

type Props = {
  visible: boolean;
  onClose: () => void;
  children: React.ReactNode;
  /** Extra style for the sheet itself (padding, gap, maxHeight). */
  style?: StyleProp<ViewStyle>;
};

/** Generous top corners: the sheet reads as a card rising from the bottom edge. */
const SHEET_RADIUS = radius.xl;

/**
 * A bottom sheet in a native Modal, for screens whose content can't live in
 * the root @gorhom sheet portal. The backdrop fades while the sheet springs
 * up from the bottom edge, and on close it slides back down before the Modal
 * unmounts — the system `fade`/`slide` animations move the dimmed backdrop
 * with the sheet, which reads as a whole screen sliding in.
 */
export default function ModalSheet({
  visible,
  onClose,
  children,
  style,
}: Props) {
  const { color } = useColors();
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const keyboardHeight = useKeyboardHeight();
  const reduceMotion = useReducedMotion();
  const [mounted, setMounted] = useState(visible);
  const progress = useSharedValue(0);
  const sheetHeight = useSharedValue(windowHeight);

  useEffect(() => {
    if (visible) setMounted(true);
  }, [visible]);

  useEffect(() => {
    if (!mounted) return;
    if (visible) {
      progress.value = reduceMotion ? 1 : withSpring(1, spring.smooth);
    } else {
      progress.value = withTiming(
        0,
        { duration: reduceMotion ? 0 : 200, easing: Easing.in(Easing.cubic) },
        (finished) => {
          if (finished) scheduleOnRN(setMounted, false);
        },
      );
    }
  }, [mounted, progress, reduceMotion, visible]);

  const backdropStyle = useAnimatedStyle(() => ({
    opacity: Math.min(1, Math.max(0, progress.value)),
  }));
  const sheetStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: (1 - progress.value) * sheetHeight.value }],
  }));

  return (
    <Modal
      visible={mounted}
      transparent
      animationType="none"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onClose}
    >
      <View style={styles.root}>
        <Animated.View
          style={[
            StyleSheet.absoluteFill,
            { backgroundColor: color("scrim", 0.35) },
            backdropStyle,
          ]}
        >
          <Pressable
            style={StyleSheet.absoluteFill}
            accessibilityRole="button"
            accessibilityLabel="Close"
            onPress={onClose}
          />
        </Animated.View>
        <Animated.View
          onLayout={(e) => {
            sheetHeight.value = e.nativeEvent.layout.height;
          }}
          style={[
            styles.sheet,
            {
              backgroundColor: color("bg"),
              // A Modal isn't resized for the keyboard, so the sheet makes room itself.
              paddingBottom: Math.max(
                insets.bottom + space.lg,
                34,
                keyboardHeight > 0
                  ? keyboardHeight +
                      (Platform.OS === "android" ? insets.bottom : 0) +
                      space.sm
                  : 0,
              ),
              maxHeight: windowHeight - insets.top - space["2xl"],
            },
            style,
            sheetStyle,
          ]}
        >
          <View
            style={[styles.handle, { backgroundColor: color("grabber") }]}
          />
          {children}
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    justifyContent: "flex-end",
  },
  sheet: {
    borderTopLeftRadius: SHEET_RADIUS,
    borderTopRightRadius: SHEET_RADIUS,
    borderCurve: "continuous",
    boxShadow: shadows.sheet,
    paddingHorizontal: 18,
    paddingTop: 10,
    gap: space.md,
  },
  handle: {
    alignSelf: "center",
    width: 36,
    height: 5,
    borderRadius: radius.full,
    marginBottom: space.xs,
  },
});
