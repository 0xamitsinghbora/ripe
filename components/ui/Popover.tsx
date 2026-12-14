import { StyleSheet, View } from "react-native";
import Surface from "./Surface";
import getShadow from "@/lib/ui/getShadow";
import * as PopoverPrimitive from "@rn-primitives/popover";
import Button from "./Button";
import { useRef } from "react";
import { TriggerRef } from "@rn-primitives/popover";
import Animated, { Easing, Keyframe } from "react-native-reanimated";
import { LucideIcon } from "lucide-react-native";
import Text from "./Text";
import useColors from "@/lib/ui/useColors";
import { minTouch, radius, space } from "@/lib/ui/tokens";

/** The menu's enter/exit animation length. */
const ANIMATION_MS = 200;

const AnimatedPopoverContent = Animated.createAnimatedComponent(
  PopoverPrimitive.Content
);

const EnterFromTopRight = new Keyframe({
  0: {
    opacity: 0,
    transform: [{ translateX: 5 }, { translateY: -10 }, { scale: 0.9 }],
  },
  100: {
    opacity: 1,
    transform: [{ translateX: 0 }, { translateY: 0 }, { scale: 1 }],
    easing: Easing.out(Easing.cubic),
  },
}).duration(ANIMATION_MS);

const ExitToTopRight = new Keyframe({
  0: {
    opacity: 1,
    transform: [{ translateX: 0 }, { translateY: 0 }, { scale: 1 }],
  },
  100: {
    opacity: 0,
    transform: [{ translateX: 5 }, { translateY: -10 }, { scale: 0.9 }],
    easing: Easing.in(Easing.cubic),
  },
}).duration(ANIMATION_MS);

export type PopoverOption = {
  Icon: LucideIcon;
  text: string;
  onPress: () => void;
  destructive?: boolean;
};

type Props = {
  trigger: React.ReactNode;
  options: PopoverOption[];
  width?: number;
};

export default function Popover({ trigger, options, width = 160 }: Props) {
  const { color } = useColors();
  const popoverTriggerRef = useRef<TriggerRef>(null);

  return (
    <PopoverPrimitive.Root>
      <PopoverPrimitive.Trigger asChild ref={popoverTriggerRef}>
        {trigger}
      </PopoverPrimitive.Trigger>
      <PopoverPrimitive.Portal>
        <PopoverPrimitive.Overlay style={StyleSheet.absoluteFill}>
          <AnimatedPopoverContent
            asChild
            align="end"
            side="bottom"
            entering={EnterFromTopRight}
            exiting={ExitToTopRight}
          >
            <Surface style={[styles.card, { minWidth: width }]}>
              {options.map((option, index) => (
                <Button
                  variant="base"
                  size="sm"
                  haptics
                  key={`popover-option-${option.text}-${index}`}
                  onPress={() => {
                    // Close first and act once the menu has animated out: an
                    // option that leaves the screen (Delete) otherwise tears
                    // it down mid-animation, which crashes Android's new
                    // architecture in dispatchGetDisplayList.
                    popoverTriggerRef.current?.close();
                    setTimeout(option.onPress, ANIMATION_MS + 20);
                  }}
                  style={styles.button}
                >
                  <View style={styles.optionContainer}>
                    <option.Icon
                      size={16}
                      strokeWidth={2.25}
                      color={
                        option.destructive
                          ? color("danger")
                          : color("text")
                      }
                    />
                    <Text variant="body"
                      color={
                        option.destructive
                          ? color("danger")
                          : color("text")
                      }
                    >
                      {option.text}
                    </Text>
                  </View>
                </Button>
              ))}
            </Surface>
          </AnimatedPopoverContent>
        </PopoverPrimitive.Overlay>
      </PopoverPrimitive.Portal>
    </PopoverPrimitive.Root>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: 0,
    ...getShadow("overlay"),
  },
  // Icons and labels start on one line, like a native menu.
  button: {
    justifyContent: "flex-start",
    paddingHorizontal: space.lg,
    minHeight: minTouch,
    borderRadius: radius.md,
  },
  optionContainer: {
    alignItems: "center",
    flexDirection: "row",
    gap: space.sm,
  },
});
