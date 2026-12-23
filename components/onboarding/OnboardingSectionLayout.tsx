import { StyleSheet, View } from "react-native";
import { KeyboardStickyView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { gutter, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import Button from "../ui/Button";
import { ScreenFooter } from "../ui/screen/ScreenFooter";
import SafeArea from "../ui/SafeArea";

type Props = {
  children: React.ReactNode;
  onNext: () => void;
  isNextDisabled?: boolean;
  nextButtonText?: string;
  /** Single-choice steps move on when an option is tapped, so they have no button. */
  hideNext?: boolean;
  /** A second choice above the main button ("Skip for now"). */
  above?: React.ReactNode;
  /** A second choice below the main button ("Adjust the pace"). */
  below?: React.ReactNode;
  /** Replaces the whole footer, for steps whose main button does its own thing. */
  footer?: React.ReactNode;
};

/**
 * A step flow's frame: the step on top, and one full-width primary button
 * pinned to the bottom, always in the same place, in thumb reach. Back sits
 * top-left beside the progress bar (see OnboardingStepLayout).
 */
export default function OnboardingSectionLayout({
  children,
  onNext,
  isNextDisabled = false,
  nextButtonText,
  hideNext = false,
  above,
  below,
  footer,
}: Props) {
  const insets = useSafeAreaInsets();
  const { color } = useColors();
  return (
    <View style={styles.container}>
      <SafeArea edges={[]} style={styles.stage}>{children}</SafeArea>
      {/* Rides above the keyboard, so a typed answer (a weight, a height)
          doesn't hide the button that moves on. The footer's bottom inset is
          under the keyboard then, so it's taken back. */}
      <KeyboardStickyView offset={{ closed: 0, opened: insets.bottom }}>
        <ScreenFooter
          shadow={false}
          style={StyleSheet.flatten([
            styles.footer,
            { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: color("border") },
          ])}
        >
          {footer ?? (
            <>
              {above}
              {hideNext ? null : (
                <Button size="lg" onPress={onNext} disabled={isNextDisabled}>
                  {nextButtonText ?? "Continue"}
                </Button>
              )}
              {below}
            </>
          )}
        </ScreenFooter>
      </KeyboardStickyView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  stage: {
    overflow: "hidden",
  },
  footer: {
    flexDirection: "column",
    alignItems: "stretch",
    paddingHorizontal: gutter,
    gap: space.sm,
  },
});
