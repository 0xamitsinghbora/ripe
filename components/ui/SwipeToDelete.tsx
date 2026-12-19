import { Trash2Icon } from "lucide-react-native";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { haptic } from "@/lib/ui/haptics";
import { duration } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import Text from "./Text";

type Props = {
  onDelete: () => void;
  children: React.ReactNode;
};

const BUTTON = 84;
/** Past this share of the row, letting go deletes. */
const FULL_SWIPE = 0.55;

/**
 * A row to swipe left: a short swipe shows Delete, a long one deletes at once.
 * The caller offers Undo, and the same action somewhere a tap can reach.
 */
export default function SwipeToDelete({ onDelete, children }: Props) {
  const { color } = useColors();
  const reduceMotion = useReducedMotion();
  const x = useSharedValue(0);
  const from = useSharedValue(0);
  const width = useSharedValue(1);
  const [isOpen, setIsOpen] = useState(false);
  const timing = { duration: reduceMotion ? 0 : duration.fast };

  const close = () => {
    x.set(withTiming(0, timing));
    setIsOpen(false);
  };
  const remove = () => {
    haptic.warning();
    onDelete();
  };

  const pan = Gesture.Pan()
    .activeOffsetX([-16, 16])
    .failOffsetY([-10, 10])
    .onStart(() => {
      from.set(x.get());
    })
    .onUpdate((e) => {
      x.set(Math.max(-width.get(), Math.min(0, from.get() + e.translationX)));
    })
    .onEnd((e) => {
      const at = x.get();
      if (at < -width.get() * FULL_SWIPE) {
        x.set(withTiming(-width.get(), timing));
        scheduleOnRN(remove);
        return;
      }
      const opens = e.velocityX < -300 || (at < -BUTTON / 2 && e.velocityX < 300);
      x.set(withTiming(opens ? -BUTTON : 0, timing));
      scheduleOnRN(setIsOpen, opens);
    });
  // Out of sight at rest, or its colour would show at the card's round corners.
  const behind = useAnimatedStyle(() => ({ opacity: x.get() < 0 ? 1 : 0 }));
  const slide = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }] }));

  return (
    <View
      onLayout={(e) => {
        width.set(e.nativeEvent.layout.width);
      }}
    >
      <Animated.View
        style={[styles.under, { backgroundColor: color("accent") }, behind]}
        importantForAccessibility="no-hide-descendants"
        accessibilityElementsHidden
      >
        <Pressable accessible={false} onPress={remove} style={styles.button}>
          <Trash2Icon size={18} color={color("onAccent")} />
          <Text variant="caption" weight="700" color={color("onAccent")}>
            Delete
          </Text>
        </Pressable>
      </Animated.View>
      <GestureDetector gesture={pan}>
        <Animated.View collapsable={false} style={[{ backgroundColor: color("surface") }, slide]}>
          {children}
          {isOpen ? <Pressable accessible={false} onPress={close} style={StyleSheet.absoluteFill} /> : null}
        </Animated.View>
      </GestureDetector>
    </View>
  );
}

const styles = StyleSheet.create({
  under: { ...StyleSheet.absoluteFillObject, alignItems: "flex-end" },
  button: { width: BUTTON, flex: 1, alignItems: "center", justifyContent: "center", gap: 2 },
});
