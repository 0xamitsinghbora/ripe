import * as AlertDialogPrimitive from "@rn-primitives/alert-dialog";
import { StyleSheet, View, Pressable, useWindowDimensions } from "react-native";
import { useState } from "react";
import Surface from "./Surface";
import Text from "./Text";
import Button from "./Button";
import Animated, {
  Easing,
  FadeIn,
  FadeOut,
  Keyframe,
  ReduceMotion,
  useReducedMotion,
} from "react-native-reanimated";
import { haptic } from "@/lib/ui/haptics";
import { gutter, radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);
const AnimatedAlertDialogContent = Animated.createAnimatedComponent(
  AlertDialogPrimitive.Content
);

const ZoomIn = new Keyframe({
  0: {
    opacity: 0,
    transform: [{ scale: 0.96 }],
  },
  100: {
    opacity: 1,
    transform: [{ scale: 1 }],
    easing: Easing.out(Easing.cubic),
  },
}).duration(200);

const ZoomOut = new Keyframe({
  0: {
    opacity: 1,
    transform: [{ scale: 1 }],
  },
  100: {
    opacity: 0,
    transform: [{ scale: 0.98 }],
    // ease-out even on exit: ease-in holds still at the start, which reads as lag.
    easing: Easing.bezierFn(0.23, 1, 0.32, 1),
  },
}).duration(150);

type Props = {
  /** Element that opens the dialog. Omit when controlling with `open`. */
  trigger?: React.ReactNode;
  title: string;
  description: string;
  onConfirm: () => void;
  destructive?: boolean;
  confirmText?: string;
  cancelText?: string;
  /** Controlled mode — open the dialog from code (no trigger needed). */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /**
   * Render into a named `<PortalHost name=… />` — needed inside a native
   * `Modal`, which sits above the app's root portal host.
   */
  portalHost?: string;
};

export default function AlertDialog({
  trigger,
  title,
  description,
  onConfirm,
  destructive = false,
  confirmText,
  cancelText,
  open: controlledOpen,
  onOpenChange,
  portalHost,
}: Props) {
  const cancelLabel = cancelText ?? "Cancel";
  const { color } = useColors();
  const dimensions = useWindowDimensions();
  const reduceMotion = useReducedMotion();
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false);
  const open = controlledOpen ?? uncontrolledOpen;
  const setOpen = (next: boolean) => {
    if (controlledOpen === undefined) setUncontrolledOpen(next);
    onOpenChange?.(next);
  };

  return (
    <AlertDialogPrimitive.Root open={open} onOpenChange={setOpen}>
      {trigger ? <AlertDialogPrimitive.Trigger asChild>{trigger}</AlertDialogPrimitive.Trigger> : null}
      <AlertDialogPrimitive.Portal hostName={portalHost}>
        <AlertDialogPrimitive.Overlay style={styles.overlay}>
          <AnimatedPressable
            style={[styles.overlayPressable, { backgroundColor: color("black", 0.4) }]}
            onPress={() => {
              setOpen(false);
            }}
            entering={FadeIn.duration(200).reduceMotion(ReduceMotion.System)}
            exiting={FadeOut.duration(200).reduceMotion(ReduceMotion.System)}
          />
          <AnimatedAlertDialogContent
            asChild
            entering={reduceMotion ? undefined : ZoomIn}
            exiting={reduceMotion ? undefined : ZoomOut}
          >
            <Surface style={[styles.card, { width: Math.min(dimensions.width - gutter * 2, 400) }]}>
              <Text variant="title2" style={styles.title}>
                {title}
              </Text>
              <Text variant="body" tone="textSecondary" style={styles.description}>
                {description}
              </Text>
              <View style={styles.buttonRow}>
                <Button
                  variant="secondary"
                  style={styles.button}
                  onPress={() => {
                    setOpen(false);
                  }}
                >
                  {cancelLabel}
                </Button>
                <Button
                  variant={destructive ? "destructive" : "primary"}
                  style={styles.button}
                  haptics={!destructive}
                  onPress={() => {
                    if (destructive) haptic.warning();
                    setOpen(false);
                    onConfirm();
                  }}
                >
                  {confirmText ?? "Confirm"}
                </Button>
              </View>
            </Surface>
          </AnimatedAlertDialogContent>
        </AlertDialogPrimitive.Overlay>
      </AlertDialogPrimitive.Portal>
    </AlertDialogPrimitive.Root>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: "center",
    justifyContent: "center",
  },
  overlayPressable: {
    ...StyleSheet.absoluteFillObject,
  },
  card: {
    borderRadius: radius.xl,
    padding: space["2xl"],
  },
  title: {
    paddingBottom: space.sm,
  },
  description: {
    paddingBottom: space["2xl"],
  },
  buttonRow: {
    flexDirection: "row",
    gap: space.sm,
  },
  button: {
    flex: 1,
  },
});
