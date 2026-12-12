import React, { useRef, useState } from "react";
import {
  Modal,
  Pressable,
  StyleSheet,
  TextInput as RNTextInput,
  View,
} from "react-native";
import {
  ArrowLeftRightIcon,
  CalendarDaysIcon,
  CheckIcon,
  ChevronDownIcon,
  ChevronUpIcon,
  DumbbellIcon,
  FlameIcon,
  Loader2Icon,
  PlaneIcon,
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
  ReduceMotion,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import AnimateableText from "react-native-animateable-text";

import PressableScale from "@/components/ui/PressableScale";
import ErrorBanner from "@/components/ui/ErrorBanner";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import Title from "@/components/ui/Title";
import Description from "@/components/ui/Description";
import Button from "@/components/ui/Button";
import getColor from "@/lib/ui/getColor";
import { haptic } from "@/lib/ui/haptics";
import { listLayout } from "@/lib/ui/motion";
import { useProfile, useWorkoutPlan } from "@/lib/db/hooks";
import { saveActiveWorkoutPlan } from "@/lib/db/repositories/workoutPlanRepository";
import { generatePersonalizedWorkoutPlan } from "@/lib/workout/generateWorkoutPlan";
import WorkoutSetupModal from "./WorkoutSetupModal";
import EquipmentSheet from "./EquipmentSheet";
import TravelSheet from "@/components/travel/TravelSheet";
import { activeWorkoutKit, disableTravelMode } from "@/lib/travel/travelMode";
import { updateProfileData } from "@/lib/db/repositories/profileRepository";
import { matchingPreset, normalizeEquipment } from "@/lib/workout/workoutEquipment";
import type { WorkoutEquipment } from "@/shared/domain";
import { useWorkoutSession } from "@/context/WorkoutSessionContext";
import { EXERCISE_LIBRARY, getExerciseSubstitutes } from "@/shared/planning/exerciseLibrary";
import { parseWorkoutConstraintNote } from "@/shared/planning";
import { parseWorkoutConstraints } from "@/lib/api/client";
import { canUseAiBatchPrep } from "@/lib/mealPlan/batchPrep";
import { getSubscriptionStatus } from "@/lib/subscription/subscription";
import { evaluateDeloadTrigger, evaluateDoubleProgression } from "@/shared/planning/progressionEngine";
import useThemedStyles from "@/lib/ui/useThemedStyles";
import useLegacyColor from "@/lib/ui/useLegacyColor";
import { useTranslation } from "@/lib/i18n";
import { duration, radius, typeScale } from "@/lib/ui/tokens";

const accordionEntering = FadeIn.duration(duration.fast).reduceMotion(ReduceMotion.System);
const accordionExiting = FadeOut.duration(duration.fast).reduceMotion(ReduceMotion.System);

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
  const { workoutHistory } = useWorkoutSession();
  const mesocycleWeek = React.useMemo(() => {
    if (plan?.createdAt && Number.isFinite(plan.createdAt)) {
      return Math.max(1, Math.floor((Date.now() - plan.createdAt) / (7 * 86_400_000)) + 1);
    }
    const weeks = new Set(
      workoutHistory.map((s) => Math.floor(s.startTime / (7 * 86_400_000))),
    );
    return Math.max(1, weeks.size);
  }, [plan?.createdAt, workoutHistory]);

  const deloadStatus = React.useMemo(
    () =>
      evaluateDeloadTrigger({
        mesocycleWeek,
        recentSessions: workoutHistory.slice(0, 12).map((s) => ({
          dateMs: s.startTime,
          exercises: s.exercises.map((e) => ({
            exerciseName: e.exerciseName,
            sets: e.sets.map((st) => ({ weightKg: st.weight, reps: st.reps, rpe: st.rpe, completed: st.completed })),
          })),
        })),
      }),
    [mesocycleWeek, workoutHistory],
  );

  const nextProgressionFor = (exerciseName: string, repRange: string) => {
    const lib = EXERCISE_LIBRARY.find((e) => e.name.toLowerCase() === exerciseName.toLowerCase());
    const matchingSessions = workoutHistory
      .map((s) => {
        const match = s.exercises.find((e) => e.exerciseName.toLowerCase() === exerciseName.toLowerCase());
        if (!match) return null;
        return {
          dateMs: s.startTime,
          sets: match.sets.map((st) => ({ weightKg: st.weight, reps: st.reps, rpe: st.rpe, completed: st.completed })),
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
    if (matchingSessions.length === 0) return null;
    return evaluateDoubleProgression({
      compound: lib?.compound ?? true,
      primary: lib?.primary ?? ["chest"],
      targetRepRange: repRange,
      sessions: matchingSessions,
    });
  };

  const [modalVisible, setModalVisible] = useState(false);
  const [equipmentSheetVisible, setEquipmentSheetVisible] = useState(false);
  const [travelSheetVisible, setTravelSheetVisible] = useState(false);
  const [expandedDay, setExpandedDay] = useState<number>(0);
  const [swapTarget, setSwapTarget] = useState<{ dayIdx: number; exIdx: number; name: string } | null>(null);
  const [constraintNote, setConstraintNote] = useState("");
  const [constraintFeedback, setConstraintFeedback] = useState<{ summary: string; cues: string[] } | null>(null);
  const [applyingConstraint, setApplyingConstraint] = useState(false);

  const handleSwapPlanExercise = (newEx: { id: string; name: string; cue: string }) => {
    if (!plan || !swapTarget) return;
    const updatedDays = plan.days.map((d, dIdx) =>
      dIdx === swapTarget.dayIdx
        ? {
            ...d,
            exercises: d.exercises.map((ex, eIdx) =>
              eIdx === swapTarget.exIdx
                ? { ...ex, name: newEx.name, notes: newEx.cue, exerciseId: newEx.id.startsWith("ex-") ? newEx.id : undefined }
                : ex,
            ),
          }
        : d,
    );
    saveActiveWorkoutPlan({ ...plan, days: updatedDays });
    setSwapTarget(null);
  };

  const handleApplyWorkoutConstraint = async () => {
    const trimmed = constraintNote.trim();
    if (!trimmed || applyingConstraint) return;
    setApplyingConstraint(true);
    try {
      let parsed = parseWorkoutConstraintNote(trimmed);
      if (canUseAiBatchPrep(getSubscriptionStatus())) {
        try {
          parsed = await parseWorkoutConstraints({ note: trimmed });
        } catch {
          // Offline / outage fallback: keep deterministic parse.
        }
      }
      if (data && (parsed.injuries.length > 0 || parsed.sessionMinutes !== undefined)) {
        const mergedInjuries = Array.from(new Set([...(data.injuries ?? []), ...parsed.injuries]));
        updateProfileData({
          ...data,
          injuries: mergedInjuries,
          ...(parsed.sessionMinutes !== undefined ? { workoutSessionMinutes: parsed.sessionMinutes } : {}),
        });
      }
      setConstraintFeedback({ summary: parsed.summary, cues: parsed.formCues });
    } finally {
      setApplyingConstraint(false);
    }
  };

  // Generation state
  const [isGenerating, setIsGenerating] = useState(false);
  const [generationError, setGenerationError] = useState<string | null>(null);
  const lastGenerateArgsRef = useRef<{ equipment: WorkoutEquipment[]; sessionMinutes: number } | null>(null);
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
  const kit = activeWorkoutKit(data);
  const equipment = normalizeEquipment(kit.equipment);
  const swapOptions = React.useMemo(
    () => (swapTarget ? getExerciseSubstitutes(swapTarget.name, equipment, data?.injuries ?? []) : []),
    [swapTarget, equipment, data?.injuries],
  );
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

  // During Travel mode, keep home equipment & PRs untouched (ISS-032).
  const askEquipment = () => {
    if (kit.isTravel) setTravelSheetVisible(true);
    else setEquipmentSheetVisible(true);
  };

  const handleEquipmentConfirmed = (chosen: WorkoutEquipment[], sessionMinutes: number) => {
    setEquipmentSheetVisible(false);
    if (data) {
      if (data.travel?.active) {
        updateProfileData({
          ...data,
          travel: { ...data.travel, workoutEquipment: chosen, workoutSessionMinutes: sessionMinutes },
        });
      } else {
        updateProfileData({ ...data, workoutEquipment: chosen, workoutSessionMinutes: sessionMinutes });
      }
    }
    handleGenerateWorkout(chosen, sessionMinutes);
  };

  const handleGenerateWorkout = (chosenEquipment: WorkoutEquipment[], sessionMinutes: number) => {
    // A regenerate asks for a different plan than the current one.
    const variant = plan?.days.length ? (plan.generator?.variant ?? 0) + 1 : 0;
    lastGenerateArgsRef.current = { equipment: chosenEquipment, sessionMinutes };
    setGenerationError(null);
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
              injuries: data?.injuries,
              sessionMinutes,
              variant,
            });

            saveActiveWorkoutPlan(newPlan);
            haptic.success();
            setIsGenerating(false);
          } catch {
            setIsGenerating(false);
            setGenerationError(t("aiSplit.failed"));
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
          <Title variant="headline" weight="400" style={styles.generatingTitle}>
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
                <Text variant="subhead">&bull; {item}</Text>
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
                        color={getColor("accent")}
                      />
                    ) : isLoading ? (
                      <LucideSpinner color={getColor("accent")} size={16} />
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
                <SparklesIcon size={22} color={getColor("accent")} />
              </View>
              <View style={{ flex: 1 }}>
                <Text variant="body" weight="700">
                  {t("aiSplit.generateTitle")}
                </Text>
                <Text variant="caption"
                  color={getColor("textSecondary")}
                  style={{ marginTop: 2 }}
                >
                  {t("aiSplit.generateMsg")}
                </Text>
              </View>
            </View>

            {/* Profile tags from onboarding */}
            <View style={styles.profileTagsRow}>
              <View style={styles.profileTag}>
                <DumbbellIcon size={12} color={getColor("text")} />
                <Text variant="caption">
                  {expLabel}
                </Text>
              </View>
              <View style={styles.profileTag}>
                <CalendarDaysIcon size={12} color={getColor("text")} />
                <Text variant="caption">
                  {freqLabel}
                </Text>
              </View>
              <View style={styles.profileTag}>
                <ZapIcon size={12} color={getColor("text")} />
                <Text variant="caption">
                  {focusLabel}
                </Text>
              </View>
              <View style={styles.profileTag}>
                <FlameIcon size={12} color={getColor("text")} />
                <Text variant="caption">
                  {goalLabel}
                </Text>
              </View>
              {data?.workoutEquipment && (
                <View style={styles.profileTag}>
                  <WrenchIcon size={12} color={getColor("text")} />
                  <Text variant="caption">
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
                <SparklesIcon size={16} color={getColor("bg")} />
                <Text variant="subhead" weight="600" color={getColor("bg")}>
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
                <SlidersHorizontalIcon size={16} color={getColor("text")} />
              </Button>
            </View>
            {generationError ? (
              <ErrorBanner
                message={generationError}
                actionLabel={t("dietPlan.tryAgain")}
                onAction={() => {
                  const last = lastGenerateArgsRef.current;
                  if (last) handleGenerateWorkout(last.equipment, last.sessionMinutes);
                  else askEquipment();
                }}
                onDismiss={() => {
                  setGenerationError(null);
                }}
              />
            ) : null}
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

          initial={kit.equipment}
          initialMinutes={kit.sessionMinutes}

          onClose={() => {

            setEquipmentSheetVisible(false);

          }}

          onConfirm={handleEquipmentConfirmed}

        />
        <TravelSheet
          visible={travelSheetVisible}
          onClose={() => {
            setTravelSheetVisible(false);
          }}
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
            <View style={{ flex: 1, minWidth: 0 }}>
              <View style={styles.activePill}>
                <Text variant="caption" weight="700" color={getColor("accent")}>
                  {(kit.isTravel ? t("travel.workoutBadge") : t("aiSplit.active")).toUpperCase()}
                </Text>
              </View>
              <Text variant="body" weight="700">
                {t("aiSplit.splitTitle", { days: plan.days.length, focus: focusLabel })}
              </Text>
              <Text variant="caption" color={getColor("textSecondary")}>
                {expLabel} • {freqLabel} • {goalLabel}
                {kit.equipment ? ` • ${equipmentLabel}` : ""}
              </Text>
              {kit.isTravel ? (
                <PressableScale
                  feedback="light"
                  scaleTo={0.985}
                  onPress={disableTravelMode}
                  style={{ flexDirection: "row", alignItems: "center", gap: 4, marginTop: 4 }}
                >
                  <PlaneIcon size={12} color={getColor("accent")} />
                  <Text variant="caption" color={getColor("accent")}>
                    {t("travel.homeSavedHint")}
                  </Text>
                </PressableScale>
              ) : null}
            </View>

            <View style={styles.headerActions}>
              <PressableScale
                feedback="light"
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel={t("aiSplit.regenerate")}
                onPress={askEquipment}
                style={styles.iconButton}
              >
                <RefreshCwIcon size={16} color={getColor("text")} />
              </PressableScale>
              <PressableScale
                feedback="light"
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel={t("workout.workoutSettings")}
                onPress={() => {
                  setModalVisible(true);
                }}
                style={styles.iconButton}
              >
                <SlidersHorizontalIcon size={16} color={getColor("text")} />
              </PressableScale>
            </View>
          </View>

          {/* Days Accordion */}
          <Animated.View layout={listLayout} style={styles.daysList}>
            {plan.days.map((day, idx) => {
              const isExpanded = expandedDay === idx;
              return (
                <Animated.View key={`day-${idx}`} layout={listLayout} style={styles.dayItem}>
                  <PressableScale
                    feedback="selection"
                    scaleTo={0.985}
                    style={styles.dayHeader}
                    accessibilityRole="button"
                    accessibilityState={{ expanded: isExpanded }}
                    onPress={() => {
                      setExpandedDay(isExpanded ? -1 : idx);
                    }}
                  >
                    <View style={styles.dayHeaderLeft}>
                      <View style={styles.dayBadge}>
                        <Text variant="caption" weight="700" color={getColor("accent")}>
                          D{idx + 1}
                        </Text>
                      </View>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text variant="subhead" weight="600" numberOfLines={2} ellipsizeMode="tail">
                          {day.name}
                        </Text>
                        <Text variant="caption" color={getColor("textSecondary")}>
                          {day.focus} • {t("workoutPill.exercises", { count: day.exercises.length })}
                        </Text>
                      </View>
                    </View>
                    {isExpanded ? (
                      <ChevronUpIcon size={18} color={getColor("textSecondary")} />
                    ) : (
                      <ChevronDownIcon size={18} color={getColor("textSecondary")} />
                    )}
                  </PressableScale>

                  {isExpanded && (
                    <Animated.View
                      entering={accordionEntering}
                      exiting={accordionExiting}
                      layout={listLayout}
                      style={styles.exercisesList}
                    >
                      {day.exercises.map((ex, exIdx) => {
                        const prog = nextProgressionFor(ex.name, ex.reps);
                        return (
                          <View key={`ex-${exIdx}`} style={styles.exerciseRow}>
                            <View style={styles.exBullet} />
                            <View style={{ flex: 1, minWidth: 0 }}>
                              <Text variant="subhead" weight="600" numberOfLines={2} ellipsizeMode="tail">
                                {ex.name}
                              </Text>
                              <Text variant="caption" color={getColor("textSecondary")}>
                                {t("session.setCount", { count: deloadStatus.deloadRecommended ? Math.max(1, Math.round(ex.sets * deloadStatus.setScale)) : ex.sets })} &times; {ex.reps} • {t("aiSplit.rest", { seconds: ex.restSeconds })}
                                {ex.notes ? ` • ${ex.notes}` : ""}
                              </Text>
                              {prog && prog.nextTargetWeightKg > 0 ? (
                                <Text variant="caption" color={getColor("accent")}>
                                  {`Next: ${prog.nextTargetWeightKg} kg × ${prog.nextTargetReps}`}
                                </Text>
                              ) : null}
                            </View>
                            <PressableScale
                              feedback="selection"
                              hitSlop={8}
                              accessibilityRole="button"
                              accessibilityLabel={`${t("aiSplit.swapExercise")}: ${ex.name}`}
                              onPress={() => {
                                setSwapTarget({ dayIdx: idx, exIdx, name: ex.name });
                              }}
                              style={styles.iconButton}
                            >
                              <ArrowLeftRightIcon size={14} color={getColor("accent")} />
                            </PressableScale>
                          </View>
                        );
                      })}

                      {onStartExerciseLog && (
                        <Button
                          variant="secondary"
                          size="sm"
                          style={styles.logWorkoutBtn}
                          onPress={onStartExerciseLog}
                        >
                          <PlusIcon size={14} color={getColor("text")} />
                          <Text variant="caption">
                            {t("aiSplit.logWorkout")}
                          </Text>
                        </Button>
                      )}
                    </Animated.View>
                  )}
                </Animated.View>
              );
            })}
          </Animated.View>

          {deloadStatus.deloadRecommended && deloadStatus.reason ? (
            <Text variant="caption" color={getColor("warning")} style={styles.planNotes}>
              {t("aiSplit.deloadBanner", { reason: deloadStatus.reason })}
            </Text>
          ) : null}

          <View style={styles.constraintRow}>
            <RNTextInput
              value={constraintNote}
              onChangeText={setConstraintNote}
              placeholder={t("aiSplit.constraintsHint")}
              placeholderTextColor={getColor("textTertiary")}
              style={[
                styles.constraintInput,
                { color: getColor("text"), borderColor: getColor("border"), backgroundColor: getColor("bg") },
              ]}
            />
            <Button
              size="sm"
              variant="secondary"
              disabled={applyingConstraint}
              style={styles.constraintBtn}
              textProps={{ style: styles.constraintBtnText }}
              onPress={() => void handleApplyWorkoutConstraint()}
            >
              {applyingConstraint ? t("planGen.applying") : t("aiSplit.constraintsApply")}
            </Button>
          </View>
          {generationError ? (
            <ErrorBanner
              message={generationError}
              actionLabel={t("dietPlan.tryAgain")}
              onAction={() => {
                const last = lastGenerateArgsRef.current;
                if (last) handleGenerateWorkout(last.equipment, last.sessionMinutes);
                else askEquipment();
              }}
              onDismiss={() => {
                setGenerationError(null);
              }}
            />
          ) : null}
          {constraintFeedback ? (
            <View style={{ gap: 2 }}>
              <Text variant="caption" color={getColor("accent")}>
                {constraintFeedback.summary}
              </Text>
              {constraintFeedback.cues.map((cue, i) => (
                <Text key={i} variant="caption" color={getColor("textSecondary")}>
                  • {cue}
                </Text>
              ))}
            </View>
          ) : null}

          {plan.notes && (
            <Text variant="caption"
              color={getColor("textSecondary")}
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

        initial={kit.equipment}
          initialMinutes={kit.sessionMinutes}

        onClose={() => {

          setEquipmentSheetVisible(false);

        }}

        onConfirm={handleEquipmentConfirmed}

      />
      <TravelSheet
        visible={travelSheetVisible}
        onClose={() => {
          setTravelSheetVisible(false);
        }}
      />
      <Modal
        visible={swapTarget !== null}
        transparent
        animationType="fade"
        onRequestClose={() => {
          setSwapTarget(null);
        }}
      >
        <Pressable
          style={styles.swapOverlay}
          onPress={() => {
            setSwapTarget(null);
          }}
        >
          <View style={[styles.swapSheet, { backgroundColor: getColor("bg"), borderColor: getColor("border") }]}>
            <Title variant="body" style={{ marginBottom: 4 }}>
              {t("session.swapModalTitle", { name: swapTarget?.name ?? "" })}
            </Title>
            {swapOptions.length === 0 ? (
              <Text variant="subhead" tone="textSecondary">
                {t("session.swapNoOptions")}
              </Text>
            ) : (
              swapOptions.map((opt) => (
                <PressableScale
                  key={opt.id}
                  feedback="selection"
                  scaleTo={0.985}
                  style={styles.swapOption}
                  onPress={() => {
                    handleSwapPlanExercise(opt);
                  }}
                >
                  <ArrowLeftRightIcon size={15} color={getColor("accent")} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text variant="subhead" weight="600" numberOfLines={2} ellipsizeMode="tail">
                      {opt.name}
                    </Text>
                    <Text variant="caption" color={getColor("textSecondary")}>
                      {opt.equipment.join(", ")} · {opt.cue}
                    </Text>
                  </View>
                </PressableScale>
              ))
            )}
          </View>
        </Pressable>
      </Modal>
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
    borderRadius: radius.lg,
    gap: 12,
    borderWidth: 1,
    borderColor: getColor("accent", 0.3),
    backgroundColor: getColor("fill"),
  },
  bannerContent: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  bannerIconCircle: {
    width: 44,
    height: 44,
    borderRadius: radius.full,
    backgroundColor: getColor("fill", 0.35),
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
    backgroundColor: getColor("bg"),
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radius.full,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: getColor("border"),
  },
  buttonRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 4,
  },
  activePlanCard: {
    padding: 16,
    borderRadius: radius.lg,
    gap: 14,
    backgroundColor: getColor("fill"),
    borderWidth: 1,
    borderColor: getColor("border"),
  },
  planHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: 10,
  },
  activePill: {
    alignSelf: "flex-start",
    backgroundColor: getColor("fill", 0.3),
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.sm,
    marginBottom: 4,
  },
  headerActions: {
    flexDirection: "row",
    gap: 6,
    flexShrink: 0,
  },
  iconButton: {
    width: 32,
    height: 32,
    borderRadius: radius.full,
    backgroundColor: getColor("bg"),
    alignItems: "center",
    justifyContent: "center",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: getColor("border"),
    flexShrink: 0,
  },
  daysList: {
    gap: 8,
  },
  dayItem: {
    backgroundColor: getColor("bg"),
    borderRadius: radius.md,
    overflow: "hidden",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: getColor("border"),
  },
  dayHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    padding: 12,
  },
  dayHeaderLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    flex: 1,
    minWidth: 0,
  },
  dayBadge: {
    width: 28,
    height: 28,
    borderRadius: radius.full,
    backgroundColor: getColor("fill", 0.25),
    alignItems: "center",
    justifyContent: "center",
  },
  exercisesList: {
    paddingHorizontal: 12,
    paddingBottom: 12,
    gap: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: getColor("border"),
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
    borderRadius: radius.full,
    backgroundColor: getColor("accent"),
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
  constraintRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 8,
  },
  constraintInput: {
    flex: 1,
    minWidth: 160,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.md,
    paddingHorizontal: 10,
    paddingVertical: 7,
    fontSize: typeScale.caption.fontSize,
  },
  constraintBtn: {
    width: "100%",
  },
  constraintBtnText: {
    width: "100%",
  },
  swapOverlay: {
    flex: 1,
    backgroundColor: getColor("black", 0.55),
    justifyContent: "center",
    padding: 20,
  },
  swapSheet: {
    borderRadius: radius.lg,
    borderWidth: 1,
    padding: 16,
    gap: 8,
  },
  swapOption: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 8,
  },
  generatingCard: {
    padding: 20,
    borderRadius: radius.lg,
    gap: 16,
    backgroundColor: getColor("fill"),
    marginBottom: 16,
    borderWidth: 1,
    borderColor: getColor("border"),
  },
  topContainer: {
    alignItems: "center",
    gap: 8,
  },
  progressText: {
    fontSize: typeScale.title1.fontSize,
    fontWeight: "600",
    color: getColor("text"),
  },
  generatingTitle: {
    textAlign: "center",
  },
  description: {
    textAlign: "center",
  },
  checklistContainer: {
    backgroundColor: getColor("bg"),
    padding: 14,
    borderRadius: radius.md,
    gap: 8,
    overflow: "hidden",
  },
  progressContainer: {
    position: "absolute",
    left: 0,
    right: 0,
    top: 0,
    height: 4,
    backgroundColor: getColor("border"),
  },
  progressIndicator: {
    height: "100%",
    backgroundColor: getColor("accent"),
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
    borderRadius: radius.full,
    backgroundColor: getColor("border"),
  },
});
