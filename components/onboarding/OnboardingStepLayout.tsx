import { type ScrollViewProps, StyleSheet, View } from "react-native";
import { Edge } from "react-native-safe-area-context";
import { ChevronLeftIcon } from "lucide-react-native";
import useScrollY from "@/lib/hooks/reanimated/useScrollY";
import { ONBOARDING_SECTIONS } from "@/lib/onboarding/sections";
import { gutter, minTouch, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import PressableScale from "../ui/PressableScale";
import SafeArea from "../ui/SafeArea";
import { ScreenHeader } from "../ui/screen/ScreenHeader";
import { ScreenMainScrollView } from "../ui/screen/ScreenMain";
import SectionProgress from "./SectionProgress";

type Props = {
  children: React.ReactNode;
  numSteps: number;
  currentStep: number;
  /**
   * Onboarding groups its steps in named parts; other flows show one bar a
   * step. Null: only the back button (the plan and what follows it).
   */
  section?: { index: number; label: string } | null;
  showHeader: boolean;
  scrollView: boolean;
  keyboardShouldPersistTaps?: ScrollViewProps["keyboardShouldPersistTaps"];
  /** Shows a back arrow beside the progress bar. Leave out on the first step. */
  onBack?: () => void;
};

function BackButton({ onPress }: { onPress: () => void }) {
  const { color } = useColors();
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel="Back"
      hitSlop={4}
      onPress={onPress}
      style={styles.backButton}
    >
      <ChevronLeftIcon size={22} strokeWidth={2.2} color={color("text")} />
    </PressableScale>
  );
}

export default function OnboardingStepLayout({
  children,
  numSteps,
  currentStep,
  section,
  showHeader,
  scrollView,
  keyboardShouldPersistTaps,
  onBack,
}: Props) {
  const { color } = useColors();
  const contentEdges: Edge[] = showHeader ? ["left", "right"] : ["top", "left", "right"];
  const { scrollY, onScroll } = useScrollY();

  return (
    <View style={[styles.container, { backgroundColor: color("bg") }]}>
      {showHeader && (
        <ScreenHeader scrollY={scrollY} safeAreaStyle={styles.headerSafeArea}>
          <View style={styles.headerRow}>
            {onBack ? <BackButton onPress={onBack} /> : null}
            {section ? (
              <SectionProgress total={ONBOARDING_SECTIONS.length} current={section.index} label={section.label} />
            ) : section === undefined && numSteps > 0 ? (
              <SectionProgress
                total={numSteps}
                current={currentStep}
                label={`${Math.min(currentStep + 1, numSteps)} of ${numSteps}`}
              />
            ) : null}
          </View>
        </ScreenHeader>
      )}
      {scrollView ? (
        <ScreenMainScrollView
          hasStickyFooter
          scrollViewProps={{
            onScroll,
            showsVerticalScrollIndicator: false,
            ...(keyboardShouldPersistTaps ? { keyboardShouldPersistTaps } : {}),
          }}
          safeAreaProps={{ edges: contentEdges, style: styles.content }}
        >
          {children}
        </ScreenMainScrollView>
      ) : (
        <SafeArea edges={contentEdges} style={styles.content}>
          {children}
        </SafeArea>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  headerSafeArea: {
    paddingBottom: space.xs,
    paddingHorizontal: gutter,
  },
  headerRow: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    minHeight: minTouch,
    gap: space.sm,
  },
  content: {
    paddingHorizontal: gutter,
    paddingTop: space.lg,
    paddingBottom: space["3xl"],
  },
  backButton: {
    width: minTouch,
    height: minTouch,
    // The arrow itself lines up with the text below it.
    marginLeft: -space.md,
    alignItems: "center",
    justifyContent: "center",
  },
});
