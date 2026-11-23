import Description from "@/components/ui/Description";
import Text from "@/components/ui/Text";
import Title from "@/components/ui/Title";
import getColor from "@/lib/ui/getColor";
import { CheckIcon, Loader2Icon } from "lucide-react-native";
import { LayoutChangeEvent, StyleSheet, View } from "react-native";
import { useEffect, useState } from "react";
import AnimateableText from "react-native-animateable-text";
import Animated, {
  cancelAnimation,
  Easing,
  FadeIn,
  FadeInDown,
  FadeOut,
  FadeOutDown,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import {
  useOnboardingContext,
  type OnboardingData,
} from "@/context/OnboardingContext";
import OnboardingPlan from "./OnboardingPlan";
import computeNutritionTargets, { NutritionInputs } from "@/lib/nutrition/computeNutritionTargets";
import useThemedStyles from "@/lib/ui/useThemedStyles";
import useLegacyColor from "@/lib/ui/useLegacyColor";
import { useTranslation } from "@/lib/i18n";

const RECOMMENDATION_KEYS = ["calories", "carbs", "protein", "fat", "micronutrients"] as const;

const stageConfiguration = [
  { target: 20, descriptionIndex: 0 },
  { target: 40, descriptionIndex: 1 },
  { target: 60, descriptionIndex: 2 },
  { target: 80, descriptionIndex: 3 },
  { target: 100, descriptionIndex: 4 },
] as const;

const stageDurations = [350, 350, 350, 350, 350] as const;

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
  const getColor = useLegacyColor();
  const styles = useThemedStyles(makeStyles);
  const { data, setData, setTargets, hasCreatedPlan, setHasCreatedPlan } =
    useOnboardingContext();
  const { t } = useTranslation();
  const dailyRecommendations = RECOMMENDATION_KEYS.map((k) => t(`creatingPlan.${k}`));
  const descriptions = [
    ...dailyRecommendations.map((name) => t("creatingPlan.calculating", { name })),
    t("creatingPlan.created"),
  ];

  useEffect(() => {
    if (hasNutritionInputs(data) && !hasCreatedPlan) {
      setTargets(computeNutritionTargets(buildNutritionArgs(data)));
    }
  }, [data, hasCreatedPlan, setTargets]);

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
      for (let i = 0; i < stageConfiguration.length; i++) {
        const { descriptionIndex, target } = stageConfiguration.at(i) ?? {
          descriptionIndex: RECOMMENDATION_KEYS.length,
          target: 100,
        };

        setCurrentDescriptionIndex(descriptionIndex);
        setActiveRecommendationIndex(
          i < RECOMMENDATION_KEYS.length ? i : null
        );

        await animateTo(target, stageDurations.at(i) ?? 2000);

        setCompletedRecommendations((prev) => {
          const next = Math.min(i + 1, RECOMMENDATION_KEYS.length);
          return prev === next ? prev : next;
        });

        if (i === stageConfiguration.length - 1) {
          setActiveRecommendationIndex(null);
          setCurrentDescriptionIndex(RECOMMENDATION_KEYS.length);
        }
      }

      setHasCreatedPlan(true);
    };

    void runStages();

    return () => {
      isCancelled = true;
      cancelAnimation(progress);
    };
  }, [hasCreatedPlan, progress, setData, setHasCreatedPlan]);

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
        <Title size="28" style={styles.title}>
          We&apos;re creating your personalized plan
        </Title>
      </View>

      <View style={styles.bottomContainer}>
        <Animated.View
          key={currentDescriptionIndex}
          entering={FadeInDown.duration(350)}
          exiting={FadeOutDown.duration(350)}
        >
          <Description style={styles.description}>
            {descriptions.at(currentDescriptionIndex) ?? ""}
          </Description>
        </Animated.View>
        <View style={styles.recommendationsContainer}>
          <View
            style={styles.progressContainer}
            onLayout={handleProgressLayout}
          >
            <Animated.View
              style={[styles.progressIndicator, progressIndicatorStyle]}
            />
          </View>
          <Title size="18" style={styles.recommendationsTitle}>
            {t("creatingPlan.dailyRecommendations")}
          </Title>
          {dailyRecommendations.map((item, i) => (
            <View key={i} style={styles.recommendationContainer}>
              <Text size="16">&bull; {item}</Text>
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
                          color={getColor("primary")}
                        />
                      ) : state === "loading" ? (
                        <LucideSpinner color={getColor("primary")} />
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

/** Onboarding data once the fields the nutrition engine needs are answered. */
type NutritionReadyData = OnboardingData & {
  sex: NonNullable<OnboardingData["sex"]>;
  activityLevel: NonNullable<OnboardingData["activityLevel"]>;
  goal: NonNullable<OnboardingData["goal"]>;
};

function hasNutritionInputs(data: OnboardingData): data is NutritionReadyData {
  return (
    data.sex !== undefined &&
    data.activityLevel !== undefined &&
    data.goal !== undefined
  );
}

function deriveWeeklyWorkouts(
  activityLevel: "sedentary" | "lightly_active" | "moderately_active" | "very_active"
): "0-2" | "3-5" | "6+" {
  switch (activityLevel) {
    case "sedentary":
    case "lightly_active":
      return "0-2";
    case "moderately_active":
      return "3-5";
    case "very_active":
      return "6+";
  }
}

function deriveLegacyActivityLevel(
  activityLevel: "sedentary" | "lightly_active" | "moderately_active" | "very_active"
): "low" | "medium" | "high" {
  switch (activityLevel) {
    case "sedentary":
      return "low";
    case "lightly_active":
    case "moderately_active":
      return "medium";
    case "very_active":
      return "high";
  }
}

function buildNutritionArgs(data: NutritionReadyData): NutritionInputs {
  const { sex, activityLevel, goal } = data;

  return {
    sex,
    birthDate: data.birthDate,
    height: data.height,
    weight: data.weight,
    activityLevel: deriveLegacyActivityLevel(activityLevel),
    weeklyWorkouts: deriveWeeklyWorkouts(activityLevel),
    training: "both",
    goal,
    liftingExperience: "beginner",
    cardioExperience: "beginner",
    weightChangeRate: data.weightChangeRate,
  };
}

const makeStyles = () =>
  StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    gap: 48,
  },
  topContainer: {
    alignItems: "center",
    width: "100%",
    gap: 16,
  },
  progressText: {
    alignItems: "center",
    fontSize: 48,
    fontWeight: "600",
    color: getColor("foreground"),
    includeFontPadding: false,
  },
  title: {
    textAlign: "center",
    fontWeight: 600,
  },
  bottomContainer: {
    width: "100%",
    gap: 12,
  },
  description: {
    textAlign: "center",
  },
  recommendationsContainer: {
    width: "100%",
    backgroundColor: getColor("muted"),
    padding: 20,
    borderRadius: 16,
    gap: 10,
    overflow: "hidden",
  },
  progressContainer: {
    position: "absolute",
    left: 0,
    right: 0,
    height: 6,
    backgroundColor: getColor("secondary"),
  },
  progressIndicator: {
    height: "100%",
    backgroundColor: getColor("primary"),
  },
  recommendationsTitle: {
    fontWeight: 600,
    paddingBottom: 8,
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
    borderRadius: 999,
    backgroundColor: getColor("muted"),
  },
});
