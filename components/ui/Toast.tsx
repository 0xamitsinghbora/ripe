import React, { useEffect, useState } from "react";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import {
  Gesture,
  GestureDetector,
  GestureHandlerRootView,
} from "react-native-gesture-handler";
import Animated, {
  interpolate,
  LinearTransition,
  ReduceMotion,
  SlideInUp,
  SlideOutUp,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Text from "./Text";
import uuidv4 from "@/lib/utils/uuidv4";
import useColors from "@/lib/ui/useColors";
import { haptic } from "@/lib/ui/haptics";
import { radius, space } from "@/lib/ui/tokens";
import { CircleAlertIcon, CircleCheckIcon } from "lucide-react-native";
import getShadow from "@/lib/ui/getShadow";
import { scheduleOnRN } from "react-native-worklets";

export type ToastOptions = {
  text: string;
  variant?: "default" | "success" | "error";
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
      const id = uuidv4();
      const toast: ToastItemType = { id, ...options };
      setToasts((current) => [...current, toast]);

      const duration = 3000;
      setTimeout(() => {
        setToasts((current) => current.filter((t) => t.id !== id));
      }, duration);
    });

    return unsubscribe;
  }, []);

  return (
    <GestureHandlerRootView style={[styles.container, { top: top + 16 }]}>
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
        entering={SlideInUp.springify().reduceMotion(ReduceMotion.System)}
        exiting={SlideOutUp.springify().reduceMotion(ReduceMotion.System)}
        layout={LinearTransition.springify().reduceMotion(ReduceMotion.System)}
        accessibilityRole="alert"
        accessibilityLiveRegion="polite"
        style={[
          styles.toast,
          { backgroundColor: color("accent"), maxWidth: width - space["2xl"] },
          animatedStyle,
        ]}
      >
        <View style={styles.row}>
          {StatusIcon && (
            <StatusIcon
              size={18}
              strokeWidth={2}
              color={color(variant === "success" ? "success" : "danger")}
            />
          )}
          <Text variant="subhead" color={color("onAccent")} style={styles.text} numberOfLines={2}>
            {text}
          </Text>
        </View>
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
    gap: 8,
    alignItems: "center",
  },
  toast: {
    paddingVertical: space.md,
    paddingHorizontal: space.lg,
    borderRadius: radius.full,
    ...getShadow("overlay"),
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
  },
  text: {
    flexShrink: 1,
    fontWeight: "500",
  },
});
