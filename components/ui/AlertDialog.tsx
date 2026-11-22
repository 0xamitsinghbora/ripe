import * as AlertDialogPrimitive from "@rn-primitives/alert-dialog";
import getColor from "@/lib/ui/getColor";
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
} from "react-native-reanimated";
import { haptic } from "@/lib/ui/haptics";
import useThemedStyles from "@/lib/ui/useThemedStyles";
import { useTranslation } from "@/lib/i18n";

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);
const AnimatedAlertDialogContent = Animated.createAnimatedComponent(
  AlertDialogPrimitive.Content
);

const ZoomIn = new Keyframe({
  0: {
    opacity: 0,
    transform: [{ scale: 0.9 }],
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
    transform: [{ scale: 0.9 }],
    easing: Easing.in(Easing.cubic),
  },
}).duration(200);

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
  const { t } = useTranslation();
  const cancelLabel = cancelText ?? t("common.cancel");
  const styles = useThemedStyles(makeStyles);
  const dimensions = useWindowDimensions();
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
            style={styles.overlayPressable}
            onPress={() => {
              setOpen(false);
            }}
            entering={FadeIn.duration(200)}
            exiting={FadeOut.duration(200)}
          />
          <AnimatedAlertDialogContent
            asChild
            entering={ZoomIn}
            exiting={ZoomOut}
          >
            <Surface style={{ width: dimensions.width - 32 }}>
              <Text variant="title2" style={styles.title}>
                {title}
              </Text>
              <Text variant="body" tone="textSecondary" style={styles.description}>
                {description}
              </Text>
              <View style={styles.buttonRow}>
                <Button
                  variant="secondary"
                  size="sm"
                  style={styles.button}
                  onPress={() => {
                    setOpen(false);
                  }}
                >
                  {cancelLabel}
                </Button>
                <Button
                  variant={destructive ? "destructive" : "primary"}
                  size="sm"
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

const makeStyles = () =>
  StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: "center",
    justifyContent: "center",
  },
  overlayPressable: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: getColor("black", 0.5),
  },
  title: {
    paddingBottom: 8,
  },
  description: {
    paddingBottom: 24,
  },
  buttonRow: {
    flexDirection: "row",
    gap: 8,
  },
  button: {
    flex: 1,
  },
});
