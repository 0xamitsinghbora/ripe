import { I18nManager, Pressable, type ScrollViewProps, StyleSheet, View } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from "react-native-reanimated";
import Text from "../ui/Text";
import useColors from "@/lib/ui/useColors";
import { minTouch, radius, space, spring } from "@/lib/ui/tokens";
import { Edge } from "react-native-safe-area-context";
import { ScreenHeader } from "../ui/screen/ScreenHeader";
import useScrollY from "@/lib/hooks/reanimated/useScrollY";
import { ScreenMainScrollView } from "../ui/screen/ScreenMain";
import SafeArea from "../ui/SafeArea";
import { useEffect } from "react";
import { ArrowLeftIcon, ArrowRightIcon } from "lucide-react-native";
import { useTranslation } from "@/lib/i18n";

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
  keyboardShouldPersistTaps?: ScrollViewProps["keyboardShouldPersistTaps"];
  /** Shows a back arrow beside the progress bar. Leave out on the first step. */
  onBack?: () => void;
};

/** Top-left back arrow: 48dp to touch, drawn without a background. */
function BackButton({ onPress }: { onPress: () => void }) {
  const { t } = useTranslation();
  const { color } = useColors();
  const Icon = I18nManager.isRTL ? ArrowRightIcon : ArrowLeftIcon;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t("common.back")}
      onPress={onPress}
      style={({ pressed }) => [styles.backButton, { opacity: pressed ? 0.5 : 1 }]}
    >
      <Icon size={24} color={color("text")} />
    </Pressable>
  );
}

export default function OnboardingStepLayout({
  children,
  sectionName,
  numSteps,
  currentStep,
  showHeader,
  scrollView,
  keyboardShouldPersistTaps,
  onBack,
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
            <View style={styles.progressRow}>
              {onBack ? <BackButton onPress={onBack} /> : null}
              <View style={styles.progress}>
                <ProgressBar value={numSteps > 0 ? (currentStep + 1) / numSteps : 0} />
              </View>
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
    paddingBottom: space.lg,
  },
  headerContainer: {
    flex: 1,
    gap: space.sm,
  },
  progressRow: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: minTouch,
    gap: space.sm,
  },
  backButton: {
    width: minTouch,
    height: minTouch,
    // Line the arrow up with the screen's edge, not the padded touch area.
    marginStart: -space.md,
    alignItems: "center",
    justifyContent: "center",
  },
  progress: {
    flex: 1,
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
