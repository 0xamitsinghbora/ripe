import { StyleSheet, View } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from "react-native-reanimated";
import Text from "../ui/Text";
import useColors from "@/lib/ui/useColors";
import { radius, space, spring } from "@/lib/ui/tokens";
import { Edge } from "react-native-safe-area-context";
import { ScreenHeader } from "../ui/screen/ScreenHeader";
import useScrollY from "@/lib/hooks/reanimated/useScrollY";
import { ScreenMainScrollView } from "../ui/screen/ScreenMain";
import SafeArea from "../ui/SafeArea";
import { useEffect } from "react";

/** Thin continuous bar (Cal AI) that springs to the current step. */
function ProgressBar({ value }: { value: number }) {
  const { color } = useColors();
  const width = useSharedValue(value);

  useEffect(() => {
    width.value = withSpring(value, spring.smooth);
  }, [value, width]);

  const fillStyle = useAnimatedStyle(() => ({ width: `${width.value * 100}%` }));

  return (
    <View style={[styles.track, { backgroundColor: color("fill") }]}>
      <Animated.View style={[styles.fill, { backgroundColor: color("accent") }, fillStyle]} />
    </View>
  );
}

type Props = {
  children: React.ReactNode;
  sectionName: string;
  numSteps: number;
  currentStep: number;
  showHeader: boolean;
  scrollView: boolean;
};

export default function OnboardingStepLayout({
  children,
  sectionName,
  numSteps,
  currentStep,
  showHeader,
  scrollView,
}: Props) {
  const contentEdges: Edge[] = showHeader
    ? ["left", "right"]
    : ["top", "left", "right"];
  const { scrollY, onScroll } = useScrollY();

  return (
    <View style={styles.container}>
      {showHeader && (
        <ScreenHeader scrollY={scrollY} safeAreaStyle={styles.headerSafeArea}>
          <View style={styles.headerContainer}>
            <Text variant="caption" tone="textSecondary">
              {sectionName.toUpperCase()}
            </Text>
            <ProgressBar value={numSteps > 0 ? (currentStep + 1) / numSteps : 0} />
          </View>
        </ScreenHeader>
      )}
      {scrollView ? (
        <ScreenMainScrollView
          scrollViewProps={{ onScroll }}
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
    paddingBottom: space.lg,
  },
  headerContainer: {
    flex: 1,
    gap: space.sm,
  },
  track: {
    height: 4,
    borderRadius: radius.full,
    overflow: "hidden",
  },
  fill: {
    height: "100%",
    borderRadius: radius.full,
  },
});
