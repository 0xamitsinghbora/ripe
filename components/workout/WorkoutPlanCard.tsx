import React, { useState } from "react";
import {
  Alert,
  StyleSheet,
  TouchableOpacity,
  View,
} from "react-native";
import {
  CalendarDaysIcon,
  CheckIcon,
  ChevronDownIcon,
  ChevronUpIcon,
  DumbbellIcon,
  FlameIcon,
  Loader2Icon,
  PlusIcon,
  RefreshCwIcon,
  WrenchIcon,
  SlidersHorizontalIcon,
  SparklesIcon,
  ZapIcon,
} from "lucide-react-native";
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
import AnimateableText from "react-native-animateable-text";

import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import Title from "@/components/ui/Title";
import Description from "@/components/ui/Description";
import Button from "@/components/ui/Button";
import getColor from "@/lib/ui/getColor";
import { useProfile, useWorkoutPlan } from "@/lib/db/hooks";
import { saveActiveWorkoutPlan } from "@/lib/db/repositories/workoutPlanRepository";
import { generatePersonalizedWorkoutPlan } from "@/lib/workout/generateWorkoutPlan";
import WorkoutSetupModal from "./WorkoutSetupModal";
import EquipmentSheet from "./EquipmentSheet";
import { updateProfileData } from "@/lib/db/repositories/profileRepository";
import { matchingPreset, normalizeEquipment } from "@/lib/workout/workoutEquipment";
import type { WorkoutEquipment } from "@/shared/domain";
import useThemedStyles from "@/lib/ui/useThemedStyles";
import useLegacyColor from "@/lib/ui/useLegacyColor";
import { useTranslation } from "@/lib/i18n";

const AnimatedLoaderIcon = Animated.createAnimatedComponent(Loader2Icon);

function LucideSpinner({ color, size = 18 }: { color: string; size?: number }) {
  const rotation = useSharedValue(0);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${rotation.value}deg` }],
  }));

  React.useEffect(() => {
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

const STAGE_KEYS = ["split", "lifts", "reps", "rest", "ready"] as const;
const CHECK_KEYS = ["split", "lifts", "reps", "rest"] as const;

type Props = {
  onStartExerciseLog?: () => void;
};

export default function WorkoutPlanCard({ onStartExerciseLog }: Props) {
  const getColor = useLegacyColor();
  const { t } = useTranslation();
  const workoutStages = STAGE_KEYS.map((k) => t(`aiSplit.stage.${k}`));
  const workoutChecklist = CHECK_KEYS.map((k) => t(`aiSplit.check.${k}`));
  const styles = useThemedStyles(makeStyles);
  const profile = useProfile();
  const data = profile.data;
  const plan = useWorkoutPlan();

  const [modalVisible, setModalVisible] = useState(false);
  const [equipmentSheetVisible, setEquipmentSheetVisible] = useState(false);
  const [expandedDay, setExpandedDay] = useState<number>(0);

  // Generation state
  const [isGenerating, setIsGenerating] = useState(false);
  const [currentStageIdx, setCurrentStageIdx] = useState(0);
  const [completedCount, setCompletedCount] = useState(0);
  const progress = useSharedValue(0);

  const animatedProps = {
    progress: useAnimatedProps(() => ({
      text: `${Math.round(progress.value)}%`,
    })),
  };

  const progressIndicatorStyle = useAnimatedStyle(() => ({
    width: `${progress.value}%`,
  }));

  const experience = data?.resistanceTrainingExperience ?? "beginner";
  const frequency = data?.weeklyWorkouts ?? "3-5";
  const focus = data?.trainingFocus ?? "hypertrophy";
  const goal = data?.goal ?? "maintain";
  const equipment = normalizeEquipment(data?.workoutEquipment);
  const equipmentPreset = matchingPreset(equipment);
  const equipmentLabel = equipmentPreset
    ? t(`wequip.preset.${equipmentPreset}`)
    : t("wequip.customCount", { count: equipment.length });

  const expLabel =
    experience === "advanced"
      ? t("profile.exp.advanced")
      : experience === "intermediate"
      ? t("profile.exp.intermediate")
      : t("profile.exp.beginner");

  const freqLabel =
    frequency === "0-2"
      ? t("aiSplit.freq", { value: "1-2" })
      : frequency === "6+"
      ? t("aiSplit.freq", { value: "5+" })
      : t("aiSplit.freq", { value: "3-4" });

  const focusLabel =
    focus === "strength"
      ? t("trainFocus.strength")
      : focus === "fitness"
      ? t("trainFocus.fitness")
      : t("trainFocus.hypertrophy");

  const goalLabel =
    goal === "lose"
      ? t("profile.fatLoss")
      : goal === "gain"
      ? t("profile.muscleGain")
      : t("profile.maintenance");

  // Every generation starts by asking what the user can train with.
  const askEquipment = () => {
    setEquipmentSheetVisible(true);
  };

  const handleEquipmentConfirmed = (chosen: WorkoutEquipment[]) => {
    setEquipmentSheetVisible(false);
    if (data) updateProfileData({ ...data, workoutEquipment: chosen });
    handleGenerateWorkout(chosen);
  };

  const handleGenerateWorkout = (chosenEquipment: WorkoutEquipment[]) => {
    // A regenerate asks for a different plan than the current one.
    const variant = plan?.days.length ? (plan.generator?.variant ?? 0) + 1 : 0;
    setIsGenerating(true);
    setCurrentStageIdx(0);
    setCompletedCount(0);
    progress.value = 0;

    let current = 0;
    const interval = setInterval(() => {
      current += 1;
      if (current < workoutChecklist.length) {
        setCurrentStageIdx(current);
        setCompletedCount(current);
        progress.value = withTiming((current / workoutChecklist.length) * 100, {
          duration: 350,
        });
      } else {
        clearInterval(interval);
        setCurrentStageIdx(workoutChecklist.length);
        setCompletedCount(workoutChecklist.length);
        progress.value = withTiming(100, { duration: 300 });

        void (async () => {
          try {
            const daysNum = frequency === "0-2" ? 2 : frequency === "6+" ? 6 : 4;
            const newPlan = await generatePersonalizedWorkoutPlan({
              fitnessLevel: experience === "none" ? "beginner" : experience,
              daysPerWeek: daysNum,
              focus,
              goal:
                goal === "lose"
                  ? "fat_loss"
                  : goal === "gain"
                  ? "hypertrophy"
                  : "fitness",
              profile: data,
              equipment: chosenEquipment,
              variant,
            });

            saveActiveWorkoutPlan(newPlan);
            setIsGenerating(false);
          } catch {
            setIsGenerating(false);
            Alert.alert(t("common.error"), t("aiSplit.failed"));
          }
        })();
      }
    }, 450);
  };

  // Generating loading view
  if (isGenerating) {
    return (
      <View style={styles.generatingCard}>
        <View style={styles.topContainer}>
          <AnimateableText
            animatedProps={animatedProps.progress}
            style={styles.progressText}
          />
          <Title size="20" style={styles.generatingTitle}>
            {t("aiSplit.creating")}
          </Title>
        </View>

        <Animated.View
          key={currentStageIdx}
          entering={FadeInDown.duration(350)}
          exiting={FadeOutDown.duration(350)}
        >
          <Description style={styles.description}>
            {workoutStages[currentStageIdx] ?? ""}
          </Description>
        </Animated.View>

        <View style={styles.checklistContainer}>
          <View style={styles.progressContainer}>
            <Animated.View
              style={[styles.progressIndicator, progressIndicatorStyle]}
            />
          </View>
          {workoutChecklist.map((item, i) => {
            const isDone = i < completedCount;
            const isLoading = i === completedCount && i < workoutChecklist.length;

            return (
              <View key={i} style={styles.checkRow}>
                <Text size="14">&bull; {item}</Text>
                <View style={styles.checkIconWrapper}>
                  <Animated.View
                    key={isDone ? "done" : isLoading ? "load" : "wait"}
                    entering={FadeIn.duration(150)}
                    exiting={FadeOut.duration(150)}
                  >
                    {isDone ? (
                      <CheckIcon
                        size={16}
                        strokeWidth={2.5}
                        color={getColor("primary")}
                      />
                    ) : isLoading ? (
                      <LucideSpinner color={getColor("primary")} size={16} />
                    ) : (
                      <View style={styles.checkPlaceholder} />
                    )}
                  </Animated.View>
                </View>
              </View>
            );
          })}
        </View>
      </View>
    );
  }

  // No active workout plan: show prompt to generate
  if (!plan?.days.length) {
    return (
      <>
        <View style={styles.container}>
          <Surface style={styles.bannerCard}>
            <View style={styles.bannerContent}>
              <View style={styles.bannerIconCircle}>
                <SparklesIcon size={22} color={getColor("primary")} />
              </View>
              <View style={{ flex: 1 }}>
                <Text size="16" weight="700">
                  {t("aiSplit.generateTitle")}
                </Text>
                <Text
                  size="12"
                  color={getColor("mutedForeground")}
                  style={{ marginTop: 2 }}
                >
                  {t("aiSplit.generateMsg")}
                </Text>
              </View>
            </View>

            {/* Profile tags from onboarding */}
            <View style={styles.profileTagsRow}>
              <View style={styles.profileTag}>
                <DumbbellIcon size={12} color={getColor("foreground")} />
                <Text size="12" weight="600">
                  {expLabel}
                </Text>
              </View>
              <View style={styles.profileTag}>
                <CalendarDaysIcon size={12} color={getColor("foreground")} />
                <Text size="12" weight="600">
                  {freqLabel}
                </Text>
              </View>
              <View style={styles.profileTag}>
                <ZapIcon size={12} color={getColor("foreground")} />
                <Text size="12" weight="600">
                  {focusLabel}
                </Text>
              </View>
              <View style={styles.profileTag}>
                <FlameIcon size={12} color={getColor("foreground")} />
                <Text size="12" weight="600">
                  {goalLabel}
                </Text>
              </View>
              {data?.workoutEquipment && (
                <View style={styles.profileTag}>
                  <WrenchIcon size={12} color={getColor("foreground")} />
                  <Text size="12" weight="600">
                    {equipmentLabel}
                  </Text>
                </View>
              )}
            </View>

            <View style={styles.buttonRow}>
              <Button
                variant="primary"
                size="md"
                style={{ flex: 1 }}
                onPress={askEquipment}
              >
                <SparklesIcon size={16} color={getColor("background")} />
                <Text size="14" weight="600" color={getColor("background")}>
                  {t("aiSplit.generate")}
                </Text>
              </Button>
              <Button accessibilityLabel={t("workout.workoutSettings")}
                variant="secondary"
                size="md"
                onPress={() => {
                  setModalVisible(true);
                }}
              >
                <SlidersHorizontalIcon size={16} color={getColor("foreground")} />
              </Button>
            </View>
          </Surface>
        </View>

        <WorkoutSetupModal
          visible={modalVisible}
          onClose={() => {
            setModalVisible(false);
          }}
        />

        <EquipmentSheet

          visible={equipmentSheetVisible}

          initial={data?.workoutEquipment}

          onClose={() => {

            setEquipmentSheetVisible(false);

          }}

          onConfirm={handleEquipmentConfirmed}

        />
      </>
    );
  }

  // Active workout plan view
  return (
    <>
      <View style={styles.container}>
        <Surface style={styles.activePlanCard}>
          {/* Header */}
          <View style={styles.planHeader}>
            <View style={{ flex: 1 }}>
              <View style={styles.activePill}>
                <Text size="10" weight="700" color={getColor("primary")}>
                  {t("aiSplit.active").toUpperCase()}
                </Text>
              </View>
              <Text size="16" weight="700">
                {t("aiSplit.splitTitle", { days: plan.days.length, focus: focusLabel })}
              </Text>
              <Text size="12" color={getColor("mutedForeground")}>
                {expLabel} • {freqLabel} • {goalLabel}
                {data?.workoutEquipment ? ` • ${equipmentLabel}` : ""}
              </Text>
            </View>

            <View style={styles.headerActions}>
              <TouchableOpacity hitSlop={8} accessibilityRole="button" accessibilityLabel={t("aiSplit.regenerate")}
                onPress={askEquipment}
                style={styles.iconButton}
                activeOpacity={0.7}
              >
                <RefreshCwIcon size={16} color={getColor("foreground")} />
              </TouchableOpacity>
              <TouchableOpacity hitSlop={8} accessibilityRole="button" accessibilityLabel={t("workout.workoutSettings")}
                onPress={() => {
                  setModalVisible(true);
                }}
                style={styles.iconButton}
                activeOpacity={0.7}
              >
                <SlidersHorizontalIcon size={16} color={getColor("foreground")} />
              </TouchableOpacity>
            </View>
          </View>

          {/* Days Accordion */}
          <View style={styles.daysList}>
            {plan.days.map((day, idx) => {
              const isExpanded = expandedDay === idx;
              return (
                <View key={`day-${idx}`} style={styles.dayItem}>
                  <TouchableOpacity
                    style={styles.dayHeader}
                    onPress={() => {
                      setExpandedDay(isExpanded ? -1 : idx);
                    }}
                    activeOpacity={0.7}
                  >
                    <View style={styles.dayHeaderLeft}>
                      <View style={styles.dayBadge}>
                        <Text size="12" weight="700" color={getColor("primary")}>
                          D{idx + 1}
                        </Text>
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text size="14" weight="600" numberOfLines={1}>
                          {day.name}
                        </Text>
                        <Text size="12" color={getColor("mutedForeground")}>
                          {day.focus} • {t("workoutPill.exercises", { count: day.exercises.length })}
                        </Text>
                      </View>
                    </View>
                    {isExpanded ? (
                      <ChevronUpIcon size={18} color={getColor("mutedForeground")} />
                    ) : (
                      <ChevronDownIcon size={18} color={getColor("mutedForeground")} />
                    )}
                  </TouchableOpacity>

                  {isExpanded && (
                    <View style={styles.exercisesList}>
                      {day.exercises.map((ex, exIdx) => (
                        <View key={`ex-${exIdx}`} style={styles.exerciseRow}>
                          <View style={styles.exBullet} />
                          <View style={{ flex: 1 }}>
                            <Text size="14" weight="600">
                              {ex.name}
                            </Text>
                            <Text size="12" color={getColor("mutedForeground")}>
                              {t("session.setCount", { count: ex.sets })} &times; {ex.reps} • {t("aiSplit.rest", { seconds: ex.restSeconds })}
                              {ex.notes ? ` • ${ex.notes}` : ""}
                            </Text>
                          </View>
                        </View>
                      ))}

                      {onStartExerciseLog && (
                        <Button
                          variant="secondary"
                          size="sm"
                          style={styles.logWorkoutBtn}
                          onPress={onStartExerciseLog}
                        >
                          <PlusIcon size={14} color={getColor("foreground")} />
                          <Text size="12" weight="600">
                            {t("aiSplit.logWorkout")}
                          </Text>
                        </Button>
                      )}
                    </View>
                  )}
                </View>
              );
            })}
          </View>

          {plan.notes && (
            <Text
              size="12"
              color={getColor("mutedForeground")}
              style={styles.planNotes}
            >
              {plan.notes}
            </Text>
          )}
        </Surface>
      </View>

      <WorkoutSetupModal
        visible={modalVisible}
        onClose={() => {
          setModalVisible(false);
        }}
      />

      <EquipmentSheet

        visible={equipmentSheetVisible}

        initial={data?.workoutEquipment}

        onClose={() => {

          setEquipmentSheetVisible(false);

        }}

        onConfirm={handleEquipmentConfirmed}

      />
    </>
  );
}

const makeStyles = () =>
  StyleSheet.create({
  container: {
    marginBottom: 16,
  },
  bannerCard: {
    padding: 16,
    borderRadius: 18,
    gap: 12,
    borderWidth: 1,
    borderColor: getColor("primary", 0.3),
    backgroundColor: getColor("muted"),
  },
  bannerContent: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  bannerIconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: getColor("primaryLight", 0.35),
    alignItems: "center",
    justifyContent: "center",
  },
  profileTagsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  profileTag: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: getColor("background"),
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: getColor("secondary"),
  },
  buttonRow: {
    flexDirection: "row",
    gap: 8,
    marginTop: 4,
  },
  activePlanCard: {
    padding: 16,
    borderRadius: 18,
    gap: 14,
    backgroundColor: getColor("muted"),
    borderWidth: 1,
    borderColor: getColor("secondary"),
  },
  planHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
  },
  activePill: {
    alignSelf: "flex-start",
    backgroundColor: getColor("primaryLight", 0.3),
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    marginBottom: 4,
  },
  headerActions: {
    flexDirection: "row",
    gap: 6,
  },
  iconButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: getColor("background"),
    alignItems: "center",
    justifyContent: "center",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: getColor("secondary"),
  },
  daysList: {
    gap: 8,
  },
  dayItem: {
    backgroundColor: getColor("background"),
    borderRadius: 12,
    overflow: "hidden",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: getColor("secondary"),
  },
  dayHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: 12,
  },
  dayHeaderLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    flex: 1,
  },
  dayBadge: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: getColor("primaryLight", 0.25),
    alignItems: "center",
    justifyContent: "center",
  },
  exercisesList: {
    paddingHorizontal: 12,
    paddingBottom: 12,
    gap: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: getColor("secondary"),
    paddingTop: 8,
  },
  exerciseRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
  },
  exBullet: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: getColor("primary"),
    marginTop: 6,
  },
  logWorkoutBtn: {
    flexDirection: "row",
    gap: 6,
    marginTop: 4,
  },
  planNotes: {
    lineHeight: 16,
    paddingTop: 4,
  },
  generatingCard: {
    padding: 20,
    borderRadius: 18,
    gap: 16,
    backgroundColor: getColor("muted"),
    marginBottom: 16,
    borderWidth: 1,
    borderColor: getColor("secondary"),
  },
  topContainer: {
    alignItems: "center",
    gap: 8,
  },
  progressText: {
    fontSize: 36,
    fontWeight: "600",
    color: getColor("foreground"),
  },
  generatingTitle: {
    textAlign: "center",
  },
  description: {
    textAlign: "center",
  },
  checklistContainer: {
    backgroundColor: getColor("background"),
    padding: 14,
    borderRadius: 12,
    gap: 8,
    overflow: "hidden",
  },
  progressContainer: {
    position: "absolute",
    left: 0,
    right: 0,
    top: 0,
    height: 4,
    backgroundColor: getColor("secondary"),
  },
  progressIndicator: {
    height: "100%",
    backgroundColor: getColor("primary"),
  },
  checkRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  checkIconWrapper: {
    width: 20,
    height: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  checkPlaceholder: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: getColor("secondary"),
  },
});
