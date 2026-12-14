import Text from "@/components/ui/Text";
import Title from "@/components/ui/Title";
import { CheckIcon, Loader2Icon } from "lucide-react-native";
import { LayoutChangeEvent, StyleSheet, View } from "react-native";
import { useEffect, useMemo, useState } from "react";
import AnimateableText from "react-native-animateable-text";
import Animated, {
  cancelAnimation,
  Easing,
  FadeIn,
  FadeOut,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { useOnboardingContext } from "@/context/OnboardingContext";
import OnboardingPlan from "./OnboardingPlan";
import useColors from "@/lib/ui/useColors";
import { radius, space, typeScale } from "@/lib/ui/tokens";

const RECOMMENDATION_LABELS = ["Calories", "Carbs", "Protein", "Fat", "Micronutrients"] as const;

const stageConfiguration = [
  { target: 20, descriptionIndex: 0 },
  { target: 40, descriptionIndex: 1 },
  { target: 60, descriptionIndex: 2 },
  { target: 80, descriptionIndex: 3 },
  { target: 100, descriptionIndex: 4 },
] as const;

/** About 1.3 s in all: long enough to read as work, short enough not to wait. */
const stageDurations = [250, 250, 250, 250, 250] as const;
/**
 * The step slides in first (Onboarding's entering animation, ~300 ms). Ticking
 * the list during the slide meant items finished while the card was still
 * clipped off the right edge.
 */
const START_AFTER_SLIDE_MS = 350;

const AnimatedLoaderIcon = Animated.createAnimatedComponent(Loader2Icon);

type LucideSpinnerProps = {
  color: string;
  size?: number;
};

function LucideSpinner({ color, size = 18 }: LucideSpinnerProps) {
  const rotation = useSharedValue(0);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${rotation.value}deg` }],
  }));

  useEffect(() => {
    rotation.value = withRepeat(
      withTiming(360, { duration: 900, easing: Easing.linear }),
      -1,
      false
    );

    return () => {
      cancelAnimation(rotation);
      rotation.value = 0;
    };
  }, [rotation]);

  return (
    <AnimatedLoaderIcon
      style={animatedStyle}
      size={size}
      color={color}
      strokeWidth={2.5}
    />
  );
}

export default function OnboardingCreatingPlan() {
  const { color } = useColors();
  const styles = useMemo(() => makeStyles(color), [color]);
  const { hasCreatedPlan, setHasCreatedPlan } = useOnboardingContext();
  const dailyRecommendations = RECOMMENDATION_LABELS;
  const descriptions = [
    ...dailyRecommendations.map((name) => `Calculating ${name}...`),
    "Your plan is ready",
  ];

  const progress = useSharedValue(0);
  const progressWidth = useSharedValue(0);
  const [currentDescriptionIndex, setCurrentDescriptionIndex] = useState(
    () => 0
  );
  const [completedRecommendations, setCompletedRecommendations] = useState(
    () => 0
  );
  const [activeRecommendationIndex, setActiveRecommendationIndex] = useState<
    number | null
  >(0);

  const animatedProps = {
    progress: useAnimatedProps(() => ({
      text: `${Math.round(progress.value)}%`,
    })),
  };

  const progressIndicatorStyle = useAnimatedStyle(() => ({
    width: (progressWidth.value * progress.value) / 100,
  }));

  const handleProgressLayout = ({ nativeEvent }: LayoutChangeEvent) => {
    progressWidth.value = nativeEvent.layout.width;
  };

  useEffect(() => {
    let isCancelled = false;

    if (hasCreatedPlan) {
      return () => {
        cancelAnimation(progress);
      };
    }

    const animateTo = (target: number, duration: number) =>
      new Promise<void>((resolve) => {
        progress.value = withTiming(
          target,
          { duration, easing: Easing.inOut(Easing.ease) },
          (finished) => {
            if (finished && !isCancelled) {
              scheduleOnRN(resolve);
            }
          }
        );
      });

    const runStages = async () => {
      await new Promise((resolve) => setTimeout(resolve, START_AFTER_SLIDE_MS));
      if (isCancelled) return;
      for (let i = 0; i < stageConfiguration.length; i++) {
        const { descriptionIndex, target } = stageConfiguration.at(i) ?? {
          descriptionIndex: RECOMMENDATION_LABELS.length,
          target: 100,
        };

        setCurrentDescriptionIndex(descriptionIndex);
        setActiveRecommendationIndex(
          i < RECOMMENDATION_LABELS.length ? i : null
        );

        // Resolves only while not cancelled.
        await animateTo(target, stageDurations.at(i) ?? 2000);

        setCompletedRecommendations((prev) => {
          const next = Math.min(i + 1, RECOMMENDATION_LABELS.length);
          return prev === next ? prev : next;
        });

        if (i === stageConfiguration.length - 1) {
          setActiveRecommendationIndex(null);
          setCurrentDescriptionIndex(RECOMMENDATION_LABELS.length);
        }
      }

      setHasCreatedPlan(true);
    };

    void runStages();

    return () => {
      isCancelled = true;
      cancelAnimation(progress);
    };
  }, [hasCreatedPlan, progress, setHasCreatedPlan]);

  if (hasCreatedPlan) {
    return <OnboardingPlan />;
  }

  return (
    <View style={styles.container}>
      <View style={styles.topContainer}>
        <AnimateableText
          animatedProps={animatedProps.progress}
          style={styles.progressText}
        />
        <Title variant="title1" weight="400" style={styles.title}>
          We’re creating your personalised plan
        </Title>
      </View>

      <View style={styles.bottomContainer}>
        {/* One line of fixed height; the new text fades in where the old one
            was. With an exit animation too, both lines showed on top of each
            other. */}
        <Animated.View
          key={currentDescriptionIndex}
          entering={FadeIn.duration(200)}
          style={styles.descriptionLine}
        >
          <Text variant="body" tone="textSecondary" style={styles.description}>
            {descriptions.at(currentDescriptionIndex) ?? ""}
          </Text>
        </Animated.View>
        <View style={styles.recommendationsContainer}>
          <View style={styles.progressClip} pointerEvents="none">
            <View
              style={styles.progressContainer}
              onLayout={handleProgressLayout}
            >
              <Animated.View
                style={[styles.progressIndicator, progressIndicatorStyle]}
              />
            </View>
          </View>
          <Title variant="headline" weight="400" style={styles.recommendationsTitle}>
            Your daily target
          </Title>
          {dailyRecommendations.map((item, i) => (
            <View key={i} style={styles.recommendationContainer}>
              <Text variant="body">&bull; {item}</Text>
              <View style={styles.recommendationLoading}>
                {(() => {
                  const state =
                    i < completedRecommendations
                      ? "completed"
                      : i === activeRecommendationIndex
                        ? "loading"
                        : "pending";

                  return (
                    <Animated.View
                      key={state}
                      entering={FadeIn.duration(150)}
                      exiting={FadeOut.duration(150)}
                      style={styles.recommendationAnimatedContainer}
                    >
                      {state === "completed" ? (
                        <CheckIcon
                          size={18}
                          strokeWidth={2.5}
                          color={color("accent")}
                        />
                      ) : state === "loading" ? (
                        <LucideSpinner color={color("accent")} />
                      ) : (
                        <View style={styles.recommendationPlaceholder} />
                      )}
                    </Animated.View>
                  );
                })()}
              </View>
            </View>
          ))}
        </View>
      </View>
    </View>
  );
}

const makeStyles = (color: ReturnType<typeof useColors>["color"]) =>
  StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    gap: space["3xl"],
  },
  topContainer: {
    alignItems: "center",
    width: "100%",
    gap: space.lg,
  },
  progressText: {
    alignItems: "center",
    fontSize: typeScale.display.fontSize,
    fontWeight: "600",
    color: color("text"),
    includeFontPadding: false,
  },
  title: {
    textAlign: "center",
    fontWeight: 600,
  },
  bottomContainer: {
    width: "100%",
    gap: space.md,
  },
  descriptionLine: {
    height: typeScale.body.lineHeight * 2,
    justifyContent: "center",
  },
  description: {
    textAlign: "center",
  },
  recommendationsContainer: {
    width: "100%",
    backgroundColor: color("fill"),
    padding: 20,
    borderRadius: radius.md,
    gap: 10,
    overflow: "hidden",
  },
  // A full-size layer with the card's radius clips the bar: on Android the
  // padded card didn't reliably clip its absolute child, and the bar poked
  // past the top-left corner.
  progressClip: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: radius.md,
    overflow: "hidden",
  },
  progressContainer: {
    height: 6,
    backgroundColor: color("border"),
  },
  progressIndicator: {
    height: "100%",
    backgroundColor: color("accent"),
  },
  recommendationsTitle: {
    fontWeight: 600,
    paddingBottom: space.sm,
  },
  recommendationContainer: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  recommendationLoading: {
    width: 24,
    height: 24,
    alignItems: "center",
    justifyContent: "center",
  },
  recommendationAnimatedContainer: {
    alignItems: "center",
    justifyContent: "center",
    width: "100%",
    height: "100%",
  },
  recommendationPlaceholder: {
    width: 12,
    height: 12,
    borderRadius: radius.full,
    backgroundColor: color("fill"),
  },
});
