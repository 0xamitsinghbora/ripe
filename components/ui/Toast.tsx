import React, { useEffect, useState } from "react";
import { Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import {
  Gesture,
  GestureDetector,
  GestureHandlerRootView,
} from "react-native-gesture-handler";
import Animated, {
  FadeInUp,
  FadeOutUp,
  interpolate,
  LinearTransition,
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Text from "./Text";
import generateId from "@/lib/db/id";
import useColors from "@/lib/ui/useColors";
import { haptic } from "@/lib/ui/haptics";
import { continuousCurve, gutter, radius, space } from "@/lib/ui/tokens";
import { CircleAlertIcon, CircleCheckIcon } from "lucide-react-native";
import getShadow from "@/lib/ui/getShadow";
import { scheduleOnRN } from "react-native-worklets";

type ToastOptions = {
  text: string;
  variant?: "default" | "success" | "error";
  /** One button on the toast (e.g. Undo). Tapping it runs and dismisses; the toast stays up longer. */
  action?: { label: string; onPress: () => void };
};

type ToastItemType = {
  id: string;
} & ToastOptions;

class ToastEmitter {
  private handlers: ((options: ToastOptions) => void)[] = [];

  on(handler: (options: ToastOptions) => void) {
    this.handlers.push(handler);
    return () => {
      this.off(handler);
    };
  }
  off(handler: (options: ToastOptions) => void) {
    this.handlers = this.handlers.filter((h) => h !== handler);
  }
  emit(options: ToastOptions) {
    this.handlers.forEach((h) => {
      h(options);
    });
  }
}

const emitter = new ToastEmitter();

export const Toast = {
  show(options: ToastOptions) {
    emitter.emit(options);
  },
};

export default function ToastProvider() {
  const [toasts, setToasts] = useState<ToastItemType[]>([]);
  const { top } = useSafeAreaInsets();

  useEffect(() => {
    const unsubscribe = emitter.on((options: ToastOptions) => {
      if (options.variant === "error") haptic.warning();
      const id = generateId();
      const toast: ToastItemType = { id, ...options };
      setToasts((current) => [...current, toast]);

      // Long enough to reach the action.
      const duration = options.action ? 5000 : 3000;
      setTimeout(() => {
        setToasts((current) => current.filter((t) => t.id !== id));
      }, duration);
    });

    return unsubscribe;
  }, []);

  return (
    <GestureHandlerRootView
      pointerEvents="box-none"
      style={[styles.container, { top: top + space.sm }]}
    >
      {toasts.map((toast) => (
        <ToastItem
          key={toast.id}
          {...toast}
          onDismiss={() => {
            setToasts((current) => current.filter((t) => t.id !== toast.id));
          }}
        />
      ))}
    </GestureHandlerRootView>
  );
}

function ToastItem({
  text,
  variant = "default",
  action,
  onDismiss,
}: ToastItemType & { onDismiss: () => void }) {
  const { color } = useColors();
  const { width } = useWindowDimensions();
  const StatusIcon =
    variant === "success" ? CircleCheckIcon : variant === "error" ? CircleAlertIcon : null;

  const translateY = useSharedValue(0);
  const panGesture = Gesture.Pan()
    .onUpdate((event) => {
      translateY.value = event.translationY;
    })
    .onEnd((event) => {
      if (event.translationY < -20) {
        scheduleOnRN(onDismiss);
      } else {
        translateY.value = withSpring(0, { damping: 15, stiffness: 150 });
      }
    });
  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: translateY.value }],
    opacity: interpolate(translateY.value, [-100, 0], [0.5, 1]),
  }));

  return (
    <GestureDetector gesture={panGesture}>
      <Animated.View
        entering={FadeInUp.duration(220).reduceMotion(ReduceMotion.System)}
        exiting={FadeOutUp.duration(160).reduceMotion(ReduceMotion.System)}
        layout={LinearTransition.duration(200).reduceMotion(ReduceMotion.System)}
      >
        <Animated.View
          accessibilityRole="alert"
          accessibilityLiveRegion="polite"
          style={[
            styles.toast,
            {
              backgroundColor: color("surfaceRaised"),
              borderColor: color("border"),
              maxWidth: width - gutter * 2,
            },
            getShadow("overlay"),
            animatedStyle,
          ]}
        >
          <View style={styles.row}>
            {StatusIcon && (
              <StatusIcon
                size={18}
                strokeWidth={2.25}
                color={color(variant === "success" ? "success" : "danger")}
              />
            )}
            <Text variant="subhead" weight="500" style={styles.text} numberOfLines={2}>
              {text}
            </Text>
            {action ? (
              <Pressable
                hitSlop={12}
                accessibilityRole="button"
                accessibilityLabel={action.label}
                onPress={() => {
                  haptic.selection();
                  action.onPress();
                  onDismiss();
                }}
                style={({ pressed }) => [
                  styles.action,
                  { borderStartColor: color("border") },
                  pressed && { opacity: 0.6 },
                ]}
              >
                <Text variant="subhead" weight="600" tone="accent">
                  {action.label}
                </Text>
              </Pressable>
            ) : null}
          </View>
        </Animated.View>
      </Animated.View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  container: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    gap: space.sm,
    alignItems: "center",
  },
  // A quiet raised card, not a coloured pill: the message is the content, and
  // only the status icon and the action carry colour.
  toast: {
    minHeight: 44,
    justifyContent: "center",
    paddingVertical: space.sm + 2,
    paddingHorizontal: space.lg,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    ...continuousCurve,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
  },
  text: {
    flexShrink: 1,
  },
  action: {
    marginStart: space.xs,
    paddingStart: space.md,
    borderStartWidth: StyleSheet.hairlineWidth,
  },
});
