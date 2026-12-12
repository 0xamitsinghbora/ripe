import { StyleSheet, View } from "react-native";
import { KeyboardStickyView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Button from "../ui/Button";
import { ScreenFooter } from "../ui/screen/ScreenFooter";
import SafeArea from "../ui/SafeArea";
import { useTranslation } from "@/lib/i18n";

type Props = {
  children: React.ReactNode;
  onNext: () => void;
  isNextDisabled?: boolean;
  nextButtonText?: string;
  /** Single-choice steps move on when an option is tapped, so they have no Next. */
  hideNext?: boolean;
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
}: Props) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  return (
    <View style={styles.container}>
      <SafeArea edges={[]}>{children}</SafeArea>
      {/* Rides above the keyboard, so a typed answer (a budget, a weight)
          doesn't hide the button that moves on. The footer's bottom inset is
          under the keyboard then, so it's taken back. */}
      <KeyboardStickyView offset={{ closed: 0, opened: insets.bottom }}>
        <ScreenFooter style={{ boxShadow: [] }}>
          {hideNext ? null : (
            <Button
              variant="primary"
              size="md"
              style={styles.nextButton}
              onPress={onNext}
              disabled={isNextDisabled}
            >
              {nextButtonText ?? t("common.next")}
            </Button>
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
  nextButton: {
    flex: 1,
    // `md` is 56dp: keep it at least that tall.
    minHeight: 56,
  },
});
