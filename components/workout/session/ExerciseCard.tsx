import React, { useMemo, useState } from "react";
import {
  StyleSheet,
  View,
  TextInput as RNTextInput,
} from "react-native";
import {
  ArrowLeftRightIcon,
  CheckIcon,
  PlusIcon,
  Trash2Icon,
  TriangleAlertIcon,
  MoreVerticalIcon,
  TimerIcon,
  DiscIcon,
} from "lucide-react-native";
import Animated from "react-native-reanimated";
import { listEntering, listExiting, listLayout } from "@/lib/ui/motion";
import PressableScale from "@/components/ui/PressableScale";
import Text from "@/components/ui/Text";
import ModalSheet from "@/components/ui/ModalSheet";
import Title from "@/components/ui/Title";
import Surface from "@/components/ui/Surface";
import useColors from "@/lib/ui/useColors";
import type { ColorName } from "@/lib/ui/getColor";
import { haptic } from "@/lib/ui/haptics";
import { minTouch, radius, space, typeScale } from "@/lib/ui/tokens";
import { useProfile } from "@/lib/db/hooks";
import { getUserLocaleInfo } from "@/lib/units/localization";
import { useWorkoutSession } from "@/context/WorkoutSessionContext";
import PlateCalculatorModal from "../equipment/PlateCalculatorModal";
import { getExerciseSubstitutes } from "@/shared/planning/exerciseLibrary";
import { normalizeEquipment } from "@/lib/workout/workoutEquipment";
import { getLatestExerciseNote } from "@/lib/workout/voiceWorkoutStorage";
import type {
  WorkoutSessionExercise,
  WorkoutSetType,
} from "@/lib/workout/sessionTypes";
import { SET_TYPE_LABELS } from "@/lib/workout/sessionTypes";
import { useTranslation } from "@/lib/i18n";

type ColorFn = (name: ColorName, opacity?: number) => string;

type Props = {
  exercise: WorkoutSessionExercise;
  index: number;
};

export default function ExerciseCard({ exercise, index }: Props) {
  const { t } = useTranslation();
  const {
    workoutHistory,
    addSet,
    removeSet,
    toggleSetCompleted,
    updateSet,
    updateSetType,
    swapExercise,
    removeExercise,
    startRestTimer,
  } = useWorkoutSession();
  const latestNote = useMemo(
    () => getLatestExerciseNote(workoutHistory, exercise.exerciseName),
    [workoutHistory, exercise.exerciseName],
  );

  const { color } = useColors();
  const styles = useMemo(() => makeStyles(color), [color]);
  const profile = useProfile();
  const isImperial =
    (profile.data?.measurementSystem ??
      getUserLocaleInfo().measurementSystem) === "imperial";
  const weightUnit = isImperial ? "lbs" : "kg";

  // Menu states
  const [menuVisible, setMenuVisible] = useState(false);
  const [swapModalVisible, setSwapModalVisible] = useState(false);
  const [plateCalcVisible, setPlateCalcVisible] = useState(false);
  const [setTypeTargetSetId, setSetTypeTargetSetId] = useState<string | null>(
    null,
  );

  const currentWorkingKg =
    exercise.sets.find((s) => s.weight > 0)?.weight ??
    exercise.sets[0]?.previous?.weight ??
    0;
  const swapOptions = useMemo(
    () =>
      getExerciseSubstitutes(
        exercise.exerciseId || exercise.exerciseName,
        profile.data?.workoutEquipment
          ? normalizeEquipment(profile.data.workoutEquipment)
          : undefined,
        profile.data?.injuries ?? [],
        currentWorkingKg,
      ),
    [
      exercise.exerciseId,
      exercise.exerciseName,
      profile.data?.workoutEquipment,
      profile.data?.injuries,
      currentWorkingKg,
    ],
  );

  // Helper conversion: Internal KG <-> Display unit
  const kgToDisplay = (kg: number): string => {
    if (kg <= 0) return "";
    if (isImperial) {
      return String(Math.round(kg * 2.20462 * 10) / 10);
    }
    return String(Math.round(kg * 10) / 10);
  };

  const displayToKg = (text: string): number => {
    const val = parseFloat(text);
    if (isNaN(val) || val <= 0) return 0;
    if (isImperial) {
      return Math.round((val / 2.20462) * 10) / 10;
    }
    return Math.round(val * 10) / 10;
  };

  const isBarbell =
    exercise.equipment.toLowerCase().includes("barbell") ||
    exercise.exerciseName.toLowerCase().includes("barbell") ||
    exercise.exerciseName.toLowerCase().includes("bench press") ||
    exercise.exerciseName.toLowerCase().includes("squat") ||
    exercise.exerciseName.toLowerCase().includes("deadlift");

  return (
    <Surface style={styles.card}>
      {/* Exercise Header */}
      <View style={styles.header}>
        <View style={styles.titleInfo}>
          <View style={styles.indexBadge}>
            <Text variant="caption" style={{ fontWeight: "700" }}>
              {index + 1}
            </Text>
          </View>
          <View>
            <Text variant="headline">{exercise.exerciseName}</Text>
            <View style={styles.metaRow}>
              <Text variant="caption" color={color("textSecondary")}>
                {exercise.muscleGroup} • {exercise.equipment}
              </Text>
              <PressableScale
                feedback="selection"
                hitSlop={10}
                accessibilityRole="button"
                style={styles.restBadge}
                onPress={() => {
                  startRestTimer(
                    exercise.restTimerSeconds || 90,
                    exercise.exerciseName,
                  );
                }}
              >
                <TimerIcon size={12} color={color("textSecondary")} />
                <Text variant="caption" tone="textSecondary" numeric>
                  Rest {exercise.restTimerSeconds || 90}s
                </Text>
              </PressableScale>
            </View>
          </View>
        </View>

        <PressableScale
          feedback="light"
          accessibilityRole="button"
          accessibilityLabel={t("session.exerciseOptions")}
          style={styles.moreBtn}
          onPress={() => {
            setMenuVisible(true);
          }}
        >
          <MoreVerticalIcon size={18} color={color("textSecondary")} />
        </PressableScale>
      </View>

      {/* Past Injury / Pain Note Reminder */}
      {latestNote ? (
        <View
          style={[
            styles.pastNoteBanner,
            { backgroundColor: color("warning", 0.12) },
          ]}
        >
          <TriangleAlertIcon size={13} color={color("warning")} />
          <Text variant="caption" color={color("warning")} style={{ flex: 1 }}>
            {t("voiceWorkout.lastSessionNote", { note: latestNote.note })}
          </Text>
        </View>
      ) : null}

      {/* Hevy Sets Table Header — fixed-width columns, so labels don't scale with font size. */}
      <View style={styles.tableHeader}>
        <Text
          variant="caption"
          tone="textSecondary"
          numberOfLines={1}
          maxFontSizeMultiplier={1}
          style={styles.colSet}
        >
          {t("session.colSet")}
        </Text>
        <Text
          variant="caption"
          tone="textSecondary"
          numberOfLines={1}
          maxFontSizeMultiplier={1}
          style={styles.colPrevious}
          accessibilityLabel={t("session.previous")}
        >
          {t("session.colPrev")}
        </Text>
        <Text
          variant="caption"
          tone="textSecondary"
          numberOfLines={1}
          maxFontSizeMultiplier={1}
          style={[styles.colInput, styles.headerCenter]}
        >
          {weightUnit.toUpperCase()}
        </Text>
        <Text
          variant="caption"
          tone="textSecondary"
          numberOfLines={1}
          maxFontSizeMultiplier={1}
          style={[styles.colInput, styles.headerCenter]}
        >
          {t("session.colReps")}
        </Text>
        <View style={styles.colCheck}>
          <CheckIcon
            size={14}
            strokeWidth={2.5}
            color={color("textSecondary")}
          />
        </View>
        <View style={styles.deleteSpacer} />
      </View>

      {/* Set Rows */}
      {exercise.sets.map((set, sIdx) => {
        const isWarmup = set.type === "warmup";
        const isDrop = set.type === "dropset";
        const isFail = set.type === "failure";

        const setBadgeText = isWarmup
          ? "W"
          : isDrop
            ? "D"
            : isFail
              ? "F"
              : String(set.setNumber);

        const badgeColor = isWarmup
          ? color("warning")
          : isDrop
            ? color("info")
            : isFail
              ? color("danger")
              : color("textSecondary");

        const previousText = set.previous
          ? `${kgToDisplay(set.previous.weight)}${weightUnit} x ${set.previous.reps}`
          : "—";

        return (
          <Animated.View
            key={set.id}
            entering={listEntering}
            exiting={listExiting}
            layout={listLayout}
            style={[
              styles.setRow,
              set.completed && styles.setRowCompleted,
              sIdx % 2 === 1 && !set.completed && styles.setRowAlt,
            ]}
          >
            {/* Set Type / Number Button */}
            <PressableScale
              feedback="selection"
              style={[
                styles.badgeBtn,
                (isWarmup || isDrop || isFail) && {
                  backgroundColor: `${badgeColor}25`,
                },
              ]}
              hitSlop={{ top: 10, bottom: 10, left: 8, right: 4 }}
              accessibilityRole="button"
              accessibilityLabel={`Set ${setBadgeText}, change set type`}
              onPress={() => {
                setSetTypeTargetSetId(set.id);
              }}
            >
              <Text variant="caption" weight="700" color={badgeColor}>
                {setBadgeText}
              </Text>
            </PressableScale>

            {/* Previous */}
            <View style={styles.colPrevious}>
              <Text
                variant="caption"
                color={color("textSecondary")}
                numberOfLines={1}
              >
                {previousText}
              </Text>
            </View>

            {/* Weight Input */}
            <View style={styles.colInput}>
              <RNTextInput
                style={[styles.input, set.completed && styles.inputCompleted]}
                keyboardType="decimal-pad"
                // Typing replaces the number: tapping into "40" and typing 42 gave 4420.
                selectTextOnFocus
                placeholder={
                  set.previous ? kgToDisplay(set.previous.weight) : "0"
                }
                placeholderTextColor={color("textSecondary")}
                defaultValue={set.weight > 0 ? kgToDisplay(set.weight) : ""}
                onChangeText={(val) => {
                  updateSet(exercise.instanceId, set.id, {
                    weight: displayToKg(val),
                  });
                }}
              />
            </View>

            {/* Reps Input */}
            <View style={styles.colInput}>
              <RNTextInput
                style={[styles.input, set.completed && styles.inputCompleted]}
                keyboardType="number-pad"
                // Typing replaces the number: tapping into "40" and typing 42 gave 4420.
                selectTextOnFocus
                placeholder={set.previous ? String(set.previous.reps) : "10"}
                placeholderTextColor={color("textSecondary")}
                defaultValue={set.reps > 0 ? String(set.reps) : ""}
                onChangeText={(val) => {
                  updateSet(exercise.instanceId, set.id, {
                    reps: parseInt(val, 10) || 0,
                  });
                }}
              />
            </View>

            {/* Checkmark Completion Button */}
            <PressableScale
              accessibilityRole="checkbox"
              accessibilityState={{ checked: set.completed }}
              accessibilityLabel={
                set.completed
                  ? t("session.uncompleteSet")
                  : t("session.completeSet")
              }
              style={[
                styles.checkBtn,
                set.completed && styles.checkBtnCompleted,
              ]}
              hitSlop={{ top: 7, bottom: 7, left: 4, right: 2 }}
              onPress={() => {
                if (!set.completed) haptic.success();
                else haptic.light();
                toggleSetCompleted(exercise.instanceId, set.id);
              }}
            >
              <CheckIcon
                size={16}
                color={
                  set.completed ? color("onColor") : color("textSecondary")
                }
              />
            </PressableScale>

            {/* Delete Set */}
            <PressableScale
              feedback="light"
              accessibilityRole="button"
              accessibilityLabel={t("session.deleteSet")}
              style={styles.deleteSetBtn}
              hitSlop={{ top: 11, bottom: 11, left: 0, right: 16 }}
              onPress={() => {
                removeSet(exercise.instanceId, set.id);
              }}
            >
              <Trash2Icon size={14} color={color("textSecondary")} />
            </PressableScale>
          </Animated.View>
        );
      })}

      {/* Add Set Button */}
      <PressableScale
        feedback="light"
        scaleTo={0.985}
        accessibilityRole="button"
        style={styles.addSetBtn}
        onPress={() => {
          addSet(exercise.instanceId);
        }}
      >
        <PlusIcon size={16} color={color("text")} />
        <Text variant="subhead" style={{ fontWeight: "600" }}>
          {t("session.addSet")}
        </Text>
      </PressableScale>

      {/* Exercise Options Modal */}
      <ModalSheet
        visible={menuVisible}
        onClose={() => {
          setMenuVisible(false);
        }}
        style={styles.menuSheet}
      >
        <Title variant="body" style={styles.menuTitle}>
          {exercise.exerciseName}
        </Title>

        {isBarbell && (
          <PressableScale
            feedback="selection"
            scaleTo={0.985}
            style={styles.menuOption}
            onPress={() => {
              setMenuVisible(false);
              setPlateCalcVisible(true);
            }}
          >
            <DiscIcon size={18} color={color("text")} />
            <Text variant="body" weight="600">
              {t("session.plateCalculator")}
            </Text>
          </PressableScale>
        )}

        <PressableScale
          feedback="selection"
          scaleTo={0.985}
          style={styles.menuOption}
          onPress={() => {
            setMenuVisible(false);
            startRestTimer(
              exercise.restTimerSeconds || 90,
              exercise.exerciseName,
            );
          }}
        >
          <TimerIcon size={18} color={color("text")} />
          <Text variant="body" weight="600">
            {t("session.startRest", {
              seconds: exercise.restTimerSeconds || 90,
            })}
          </Text>
        </PressableScale>

        <PressableScale
          feedback="selection"
          scaleTo={0.985}
          style={styles.menuOption}
          onPress={() => {
            setMenuVisible(false);
            setSwapModalVisible(true);
          }}
        >
          <ArrowLeftRightIcon size={18} color={color("text")} />
          <Text variant="body" weight="600">
            {t("session.swapExercise")}
          </Text>
        </PressableScale>

        <PressableScale
          feedback="light"
          scaleTo={0.985}
          style={[
            styles.menuOption,
            { borderTopWidth: 1, borderColor: color("border") },
          ]}
          onPress={() => {
            setMenuVisible(false);
            removeExercise(exercise.instanceId);
          }}
        >
          <Trash2Icon size={18} color={color("danger")} />
          <Text variant="body" weight="600" color={color("danger")}>
            {t("session.removeExercise")}
          </Text>
        </PressableScale>
      </ModalSheet>

      {/* Mid-Workout Safe Swap Modal (ISS-088) */}
      <ModalSheet
        visible={swapModalVisible}
        onClose={() => {
          setSwapModalVisible(false);
        }}
        style={styles.menuSheet}
      >
        <Title variant="body" style={styles.menuTitle}>
          {t("session.swapModalTitle", { name: exercise.exerciseName })}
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
              style={styles.menuOption}
              onPress={() => {
                swapExercise(exercise.instanceId, {
                  exerciseId: opt.id,
                  exerciseName: opt.name,
                  muscleGroup: opt.primary[0] ?? exercise.muscleGroup,
                  equipment: opt.equipment[0] ?? "bodyweight",
                  startingWeightKg: opt.suggestedWeightKg,
                });
                setSwapModalVisible(false);
              }}
            >
              <ArrowLeftRightIcon size={16} color={color("accent")} />
              <View style={{ flex: 1 }}>
                <Text variant="body" weight="600">
                  {opt.name}
                </Text>
                <Text variant="caption" color={color("textSecondary")}>
                  {opt.equipment.join(", ")}
                  {opt.suggestedWeightKg > 0
                    ? ` · ${opt.suggestedWeightKg} kg est.`
                    : ""}
                </Text>
              </View>
            </PressableScale>
          ))
        )}
      </ModalSheet>

      {/* Set Type Selector Modal */}
      <ModalSheet
        visible={setTypeTargetSetId !== null}
        onClose={() => {
          setSetTypeTargetSetId(null);
        }}
        style={styles.menuSheet}
      >
        <Title variant="body" style={styles.menuTitle}>
          {t("session.selectSetType")}
        </Title>
        {(["normal", "warmup", "dropset", "failure"] as WorkoutSetType[]).map(
          (st) => {
            const meta = SET_TYPE_LABELS[st];
            return (
              <PressableScale
                key={`st-${st}`}
                feedback="selection"
                scaleTo={0.985}
                style={styles.menuOption}
                onPress={() => {
                  if (setTypeTargetSetId) {
                    updateSetType(exercise.instanceId, setTypeTargetSetId, st);
                  }
                  setSetTypeTargetSetId(null);
                }}
              >
                <View
                  style={[
                    styles.badgeBtn,
                    { backgroundColor: `${meta.color}25` },
                  ]}
                >
                  <Text variant="caption" weight="700" color={meta.color}>
                    {meta.badge || "1"}
                  </Text>
                </View>
                <Text variant="body" weight="600">
                  {meta.label}
                </Text>
              </PressableScale>
            );
          },
        )}
      </ModalSheet>

      {/* Plate Calculator Modal Integration */}
      {isBarbell && (
        <PlateCalculatorModal
          visible={plateCalcVisible}
          onClose={() => {
            setPlateCalcVisible(false);
          }}
          initialWeight={
            exercise.sets[0]?.weight
              ? Number(kgToDisplay(exercise.sets[0].weight))
              : 60
          }
          unit={isImperial ? "lbs" : "kg"}
          onApplyWeight={(w) => {
            if (exercise.sets.length > 0) {
              updateSet(exercise.instanceId, exercise.sets[0].id, {
                weight: displayToKg(String(w)),
              });
            }
          }}
        />
      )}
    </Surface>
  );
}

const makeStyles = (color: ColorFn) =>
  StyleSheet.create({
    card: {
      paddingVertical: space.sm,
      marginBottom: space.lg,
      backgroundColor: "transparent",
    },
    header: {
      flexDirection: "row",
      alignItems: "flex-start",
      justifyContent: "space-between",
      marginBottom: 12,
    },
    titleInfo: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      flex: 1,
    },
    indexBadge: {
      width: 26,
      height: 26,
      borderRadius: radius.sm,
      backgroundColor: color("fill"),
      alignItems: "center",
      justifyContent: "center",
    },
    metaRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      marginTop: 2,
    },
    restBadge: {
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
      backgroundColor: color("fill"),
      paddingHorizontal: space.sm,
      paddingVertical: 3,
      borderRadius: radius.full,
    },
    moreBtn: {
      minWidth: minTouch,
      minHeight: minTouch,
      alignItems: "center",
      justifyContent: "center",
    },
    tableHeader: {
      flexDirection: "row",
      alignItems: "center",
      paddingVertical: 6,
      marginBottom: 2,
    },
    // Header columns match the row controls: set badge 32, check button 34.
    colSet: {
      width: 32,
      textAlign: "center",
    },
    colPrevious: {
      flex: 1,
      paddingHorizontal: 6,
    },
    colInput: {
      width: 60,
      alignItems: "center",
      marginHorizontal: 2,
    },
    colCheck: {
      width: 34,
      alignItems: "center",
      justifyContent: "center",
    },
    headerCenter: {
      textAlign: "center",
    },
    // Same width as the per-row delete button (icon 14 + padding 18 + margin 2).
    deleteSpacer: {
      width: 34,
    },
    setRow: {
      flexDirection: "row",
      alignItems: "center",
      paddingVertical: 6,
      borderRadius: radius.sm,
    },
    setRowAlt: {},
    setRowCompleted: {
      backgroundColor: color("success", 0.14),
    },
    badgeBtn: {
      width: 32,
      height: 28,
      borderRadius: radius.sm,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: color("fill"),
    },
    input: {
      width: "100%",
      height: 36,
      borderRadius: radius.sm,
      backgroundColor: color("fill"),
      color: color("text"),
      textAlign: "center",
      fontSize: typeScale.body.fontSize,
      fontWeight: "600",
      fontVariant: ["tabular-nums"],
      paddingVertical: 0,
      includeFontPadding: false,
      textAlignVertical: "center",
    },
    inputCompleted: {
      backgroundColor: "transparent",
      color: color("text"),
    },
    checkBtn: {
      width: 34,
      height: 34,
      borderRadius: radius.sm,
      backgroundColor: color("fill"),
      alignItems: "center",
      justifyContent: "center",
    },
    checkBtnCompleted: {
      backgroundColor: color("success"),
    },
    deleteSetBtn: {
      paddingVertical: 6,
      paddingHorizontal: 9,
      marginLeft: 2,
    },
    addSetBtn: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 6,
      height: 44,
      marginTop: space.sm,
      borderRadius: radius.md,
      backgroundColor: color("fill"),
    },
    menuSheet: {
      paddingHorizontal: 20,
      gap: 0,
    },
    menuTitle: {
      marginBottom: 16,
      textAlign: "center",
    },
    menuOption: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      paddingVertical: 14,
    },
    pastNoteBanner: {
      flexDirection: "row",
      alignItems: "center",
      gap: space.xs,
      paddingHorizontal: space.sm,
      paddingVertical: 6,
      borderRadius: radius.sm,
      marginBottom: space.sm,
    },
  });
