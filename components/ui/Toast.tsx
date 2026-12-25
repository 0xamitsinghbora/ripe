import React, { useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import {
  Gesture,
  GestureDetector,
  GestureHandlerRootView,
} from "react-native-gesture-handler";
import Animated, {
  FadeInDown,
  FadeOutDown,
  interpolate,
  LinearTransition,
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import { useSegments } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTabBarHeight } from "@/components/tabs/tabBarHeight";
import Text from "./Text";
import generateId from "@/lib/db/id";
import useColors from "@/lib/ui/useColors";
import { haptic } from "@/lib/ui/haptics";
import { keepUnits } from "@/lib/ui/keepUnits";
import { continuousCurve, gutter, radius, shadowFor, space } from "@/lib/ui/tokens";
import { CircleAlertIcon, CircleCheckIcon } from "lucide-react-native";
import { scheduleOnRN } from "react-native-worklets";

type ToastOptions = {
  text: string;
  variant?: "default" | "success" | "error";
  /** One button on the toast (e.g. Undo). Tapping it runs and dismisses; the toast stays up longer. */
  action?: { label: string; onPress: () => void };
  /** Replaces any currently visible toast sharing the same key instead of stacking duplicates. */
  dedupeKey?: string;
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
  const timersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const insets = useSafeAreaInsets();
  const tabBarHeight = useTabBarHeight();
  const onTabs = useSegments().some((segment) => segment === "(tabs)");
  const bottom = onTabs && tabBarHeight > 0 ? tabBarHeight + space.lg : insets.bottom + FOOTER_CLEARANCE;

  useEffect(() => {
    const timers = timersRef.current;
    const clearTimer = (key: string) => {
      const existing = timers.get(key);
      if (existing !== undefined) {
        clearTimeout(existing);
        timers.delete(key);
      }
    };
    const unsubscribe = emitter.on((options: ToastOptions) => {
      if (options.variant === "error") haptic.warning();
      const id = options.dedupeKey ?? generateId();
      const toast: ToastItemType = { id, ...options };
      clearTimer(id);
      setToasts((current) =>
        options.dedupeKey && current.some((t) => t.id === id)
          ? current.map((t) => (t.id === id ? toast : t))
          : [...current, toast],
      );

      // Long enough to reach the action.
      const dismissAfter = (ms: number) => {
        const timer = setTimeout(() => {
          timers.delete(id);
          setToasts((current) => current.filter((t) => t.id !== id));
        }, ms);
        timers.set(id, timer);
      };
      if (!options.action) {
        dismissAfter(3000);
        return;
      }
      // With a screen reader on, an action stays until it's used or
      // dismissed: five seconds isn't enough to find it.
      void AccessibilityInfo.isScreenReaderEnabled().then((reading) => {
        if (!reading) dismissAfter(5000);
      });
    });

    return () => {
      unsubscribe();
      for (const timer of timers.values()) clearTimeout(timer);
      timers.clear();
    };
  }, []);

  return (
    <GestureHandlerRootView
      pointerEvents="box-none"
      style={[styles.container, { bottom }]}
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
  const { color, scheme } = useColors();
  const { width } = useWindowDimensions();
  const StatusIcon = variant === "error" ? CircleAlertIcon : CircleCheckIcon;

  const translateY = useSharedValue(0);
  const panGesture = Gesture.Pan()
    .onUpdate((event) => {
      translateY.value = event.translationY;
    })
    .onEnd((event) => {
      if (event.translationY > 20) {
        scheduleOnRN(onDismiss);
      } else {
        translateY.value = withSpring(0, { damping: 15, stiffness: 150 });
      }
    });
  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: translateY.value }],
    opacity: interpolate(translateY.value, [0, 100], [1, 0.5], "clamp"),
  }));

  return (
    <GestureDetector gesture={panGesture}>
      <Animated.View
        entering={FadeInDown.duration(220).reduceMotion(ReduceMotion.System)}
        exiting={FadeOutDown.duration(160).reduceMotion(ReduceMotion.System)}
        layout={LinearTransition.duration(200).reduceMotion(ReduceMotion.System)}
      >
        <Animated.View
          accessibilityRole="alert"
          accessibilityLiveRegion="polite"
          style={[
            styles.toast,
            {
              backgroundColor: color("accent"),
              boxShadow: shadowFor("float", scheme),
              maxWidth: width - gutter * 2,
            },
            animatedStyle,
          ]}
        >
          <View style={styles.row}>
            <StatusIcon size={20} strokeWidth={2.25} color={color("onAccent")} />
            <Text variant="callout" weight="600" tone="onAccent" style={styles.text} numberOfLines={5}>
              {keepUnits(text)}
            </Text>
            {action ? (
              <Pressable
                hitSlop={space.md}
                accessibilityActions={[{ name: "dismiss", label: "Dismiss" }]}
                onAccessibilityAction={({ nativeEvent }) => {
                  if (nativeEvent.actionName === "dismiss") onDismiss();
                }}
                accessibilityRole="button"
                accessibilityLabel={action.label}
                onPress={() => {
                  haptic.selection();
                  action.onPress();
                  onDismiss();
                }}
                style={({ pressed }) => [
                  styles.action,
                  pressed && { opacity: 0.6 },
                ]}
              >
                <Text variant="callout" weight="800" tone="onAccent" style={styles.actionLabel}>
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

/** Off the tabs, sit above a footer button rather than on it. */
const FOOTER_CLEARANCE = 84;

const styles = StyleSheet.create({
  container: {
    position: "absolute",
    left: 0,
    right: 0,
    gap: space.sm,
    alignItems: "center",
  },
  toast: {
    justifyContent: "center",
    paddingVertical: 14,
    paddingHorizontal: 18,
    borderRadius: radius.md,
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
    marginStart: space.sm,
  },
  actionLabel: {
    textDecorationLine: "underline",
  },
});
