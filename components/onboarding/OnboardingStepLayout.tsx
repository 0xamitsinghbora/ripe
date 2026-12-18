import { Pressable, type ScrollViewProps, StyleSheet, View } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from "react-native-reanimated";
import useColors from "@/lib/ui/useColors";
import { continuousCurve, minTouch, radius, space, spring } from "@/lib/ui/tokens";
import { Edge } from "react-native-safe-area-context";
import { ScreenHeader } from "../ui/screen/ScreenHeader";
import useScrollY from "@/lib/hooks/reanimated/useScrollY";
import { ScreenMainScrollView } from "../ui/screen/ScreenMain";
import SafeArea from "../ui/SafeArea";
import Text from "../ui/Text";
import { useEffect } from "react";
import { ArrowLeftIcon } from "lucide-react-native";

/** Crisp continuous progress track that springs to the current step. */
function ProgressBar({ value }: { value: number }) {
  const { color } = useColors();
  const width = useSharedValue(value);

  useEffect(() => {
    width.value = withSpring(value, spring.smooth);
  }, [value, width]);

  const fillStyle = useAnimatedStyle(() => ({ width: `${width.value * 100}%` }));

  return (
    <View
      style={[
        styles.track,
        { backgroundColor: color("surface"), borderColor: color("border", 0.65) },
      ]}
    >
      <Animated.View style={[styles.fill, { backgroundColor: color("accent") }, fillStyle]} />
    </View>
  );
}

type Props = {
  children: React.ReactNode;
  numSteps: number;
  currentStep: number;
  showHeader: boolean;
  scrollView: boolean;
  keyboardShouldPersistTaps?: ScrollViewProps["keyboardShouldPersistTaps"];
  /** Shows a back arrow beside the progress bar. Leave out on the first step. */
  onBack?: () => void;
};

/** Top-left back button inside a subtle Graphite pill, keeping a >= 48dp hit target. */
function BackButton({ onPress }: { onPress: () => void }) {
  const { color } = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Back"
      hitSlop={6}
      onPress={onPress}
      style={({ pressed }) => [
        styles.backButton,
        continuousCurve,
        {
          backgroundColor: color("surface"),
          borderColor: color("border", 0.65),
          opacity: pressed ? 0.6 : 1,
        },
      ]}
    >
      <ArrowLeftIcon size={20} color={color("text")} />
    </Pressable>
  );
}

export default function OnboardingStepLayout({
  children,
  numSteps,
  currentStep,
  showHeader,
  scrollView,
  keyboardShouldPersistTaps,
  onBack,
}: Props) {
  const { color } = useColors();
  const contentEdges: Edge[] = showHeader
    ? ["left", "right"]
    : ["top", "left", "right"];
  const { scrollY, onScroll } = useScrollY();
  const stepRatio = numSteps > 0 ? Math.min(1, Math.max(0, (currentStep + 1) / numSteps)) : 0;

  return (
    <View style={[styles.container, { backgroundColor: color("bg") }]}>
      {showHeader && (
        <ScreenHeader scrollY={scrollY} safeAreaStyle={styles.headerSafeArea}>
          <View style={styles.headerContainer}>
            <View style={styles.progressRow}>
              {onBack ? <BackButton onPress={onBack} /> : null}
              <View style={styles.progress}>
                <ProgressBar value={stepRatio} />
              </View>
              {numSteps > 0 ? (
                <View
                  style={[
                    styles.stepBadge,
                    continuousCurve,
                    { backgroundColor: color("surface"), borderColor: color("border", 0.65) },
                  ]}
                >
                  <Text variant="caption" weight="600" tone="textSecondary" numeric>
                    {`${Math.min(currentStep + 1, numSteps)}/${numSteps}`}
                  </Text>
                </View>
              ) : null}
            </View>
          </View>
        </ScreenHeader>
      )}
      {scrollView ? (
        <ScreenMainScrollView
          scrollViewProps={{ onScroll, ...(keyboardShouldPersistTaps ? { keyboardShouldPersistTaps } : {}) }}
          safeAreaProps={{
            edges: contentEdges,
          }}
        >
          {children}
        </ScreenMainScrollView>
      ) : (
        <SafeArea edges={contentEdges}>{children}</SafeArea>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  headerSafeArea: {
    paddingBottom: space.sm,
  },
  headerContainer: {
    flex: 1,
    gap: space.sm,
  },
  progressRow: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: minTouch,
    gap: space.md,
  },
  backButton: {
    width: 38,
    height: 38,
    borderRadius: radius.full,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: "center",
    justifyContent: "center",
  },
  progress: {
    flex: 1,
  },
  track: {
    height: 6,
    borderRadius: radius.full,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: "hidden",
  },
  fill: {
    height: "100%",
    borderRadius: radius.full,
  },
  stepBadge: {
    paddingHorizontal: space.sm,
    paddingVertical: 3,
    borderRadius: radius.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
});
