import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Pressable,
  StyleSheet,
  View,
  TextInput as RNTextInput,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from "react-native";
import {
  ArrowLeftRightIcon,
  CheckIcon,
  CirclePlayIcon,
  DiscIcon,
  EllipsisIcon,
  MinusIcon,
  PlusIcon,
  Trash2Icon,
  TriangleAlertIcon,
} from "lucide-react-native";
import ExerciseDemoSheet from "./ExerciseDemoSheet";
import Animated from "react-native-reanimated";
import { listEntering, listExiting, listLayout } from "@/lib/ui/motion";
import PressableScale from "@/components/ui/PressableScale";
import Text from "@/components/ui/Text";
import ModalSheet from "@/components/ui/ModalSheet";
import Title from "@/components/ui/Title";
import Surface from "@/components/ui/Surface";
import useColors from "@/lib/ui/useColors";
import type { ColorName } from "@/lib/ui/getColor";
import { fontFamilyFor } from "@/lib/ui/fonts";
import { haptic } from "@/lib/ui/haptics";
import { radius, space, typeScale } from "@/lib/ui/tokens";
import { kgToLbs, lbsToKg } from "@/lib/units/conversions";
import { useProfile } from "@/lib/db/hooks";
import useWeightUnit from "@/lib/units/useWeightUnit";
import { useWorkoutSession } from "@/context/WorkoutSessionContext";
import PlateCalculatorModal from "../equipment/PlateCalculatorModal";
import { getExerciseSubstitutes } from "@/shared/planning/exerciseLibrary";
import { normalizeEquipment } from "@/lib/workout/workoutEquipment";
import { getLatestExerciseNote } from "@/lib/workout/voiceWorkoutStorage";
import type {
  WorkoutSessionExercise,
  WorkoutSetType,
} from "@/lib/workout/sessionTypes";
import { DEFAULT_REST_SECONDS, SET_TYPE_LABELS } from "@/lib/workout/sessionTypes";

type ColorFn = (name: ColorName, opacity?: number) => string;

type Props = {
  exercise: WorkoutSessionExercise;
};

/** Controlled numeric capsule input that syncs external updates without breaking decimal entry. */
function NumericCapsuleInput({
  valueText,
  placeholder,
  placeholderTextColor,
  unitLabel,
  keyboardType,
  accessibilityLabel,
  onChangeText,
  capsuleStyle,
  inputStyle,
}: {
  valueText: string;
  placeholder: string;
  placeholderTextColor: string;
  unitLabel: string;
  keyboardType: "decimal-pad" | "number-pad";
  accessibilityLabel: string;
  onChangeText: (text: string) => void;
  capsuleStyle: StyleProp<ViewStyle>;
  inputStyle: StyleProp<TextStyle>;
}) {
  const inputRef = useRef<RNTextInput>(null);
  const [text, setText] = useState(valueText);
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) setText(valueText);
  }, [focused, valueText]);

  return (
    <Pressable
      onPress={() => {
        inputRef.current?.focus();
      }}
      style={capsuleStyle}
    >
      <RNTextInput
        ref={inputRef}
        style={inputStyle}
        keyboardType={keyboardType}
        selectTextOnFocus
        placeholder={placeholder}
        placeholderTextColor={placeholderTextColor}
        accessibilityLabel={accessibilityLabel}
        value={text}
        onFocus={() => {
          setFocused(true);
        }}
        onBlur={() => {
          setFocused(false);
        }}
        onChangeText={(val) => {
          setText(val);
          onChangeText(val);
        }}
      />
      <Text variant="caption" tone="textTertiary" numberOfLines={1}>
        {unitLabel}
      </Text>
    </Pressable>
  );
}

export default function ExerciseCard({ exercise }: Props) {
  const {
    workoutHistory,
    addSet,
    removeSet,
    toggleSetCompleted,
    updateSet,
    updateSetType,
    swapExercise,
    removeExercise,
  } = useWorkoutSession();
  const latestNote = useMemo(
    () => getLatestExerciseNote(workoutHistory, exercise.exerciseName),
    [workoutHistory, exercise.exerciseName],
  );

  const { color } = useColors();
  const styles = useMemo(() => makeStyles(color), [color]);
  const profile = useProfile();
  const weightUnit = useWeightUnit();
  const isImperial = weightUnit === "lbs";

  // Menu states
  const [menuVisible, setMenuVisible] = useState(false);
  const [swapModalVisible, setSwapModalVisible] = useState(false);
  const [plateCalcVisible, setPlateCalcVisible] = useState(false);
  const [demoVisible, setDemoVisible] = useState(false);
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
    const val = isImperial ? kgToLbs(kg) : kg;
    return String(Math.round(val * 10) / 10);
  };

  const displayToKg = (text: string): number => {
    const val = parseFloat(text);
    if (isNaN(val) || val <= 0) return 0;
    const kg = isImperial ? lbsToKg(val) : val;
    return Math.round(kg * 10) / 10;
  };

  const isBarbell =
    exercise.equipment.toLowerCase().includes("barbell") ||
    exercise.exerciseName.toLowerCase().includes("barbell") ||
    exercise.exerciseName.toLowerCase().includes("bench press") ||
    exercise.exerciseName.toLowerCase().includes("squat") ||
    exercise.exerciseName.toLowerCase().includes("deadlift");

  const restSeconds = exercise.restTimerSeconds || DEFAULT_REST_SECONDS;
  const completedCount = exercise.sets.filter((s) => s.completed).length;
  const totalSets = exercise.sets.length;
  const firstPendingSetId = exercise.sets.find((s) => !s.completed)?.id;
  const targetSet = exercise.sets.find((s) => s.id === setTypeTargetSetId);
  const lastSet = exercise.sets.at(-1);
  const allDone = totalSets > 0 && completedCount === totalSets;

  return (
    <Surface padding="md" style={styles.card}>
      {/* Exercise Header — tap the exercise title for the form guide */}
      <View style={styles.header}>
        <PressableScale
          feedback="light"
          scaleTo={0.985}
          accessibilityRole="button"
          accessibilityLabel={`${exercise.exerciseName}, view how to do it`}
          style={styles.titleTrigger}
          onPress={() => {
            setDemoVisible(true);
          }}
        >
          <Text variant="headline" numberOfLines={2}>
            {exercise.exerciseName}
          </Text>
          <Text variant="caption" tone="textSecondary" numberOfLines={1}>
            {`${exercise.muscleGroup} · ${exercise.equipment} · ${restSeconds}s rest`}
          </Text>
        </PressableScale>

        <PressableScale
          feedback="light"
          hitSlop={6}
          accessibilityRole="button"
          accessibilityLabel="Exercise options"
          style={styles.menuBtn}
          onPress={() => {
            setMenuVisible(true);
          }}
        >
          <EllipsisIcon size={20} color={color("textSecondary")} />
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
          <Text variant="caption" color={color("warning")} style={styles.flex1}>
            {`Last session note: ${latestNote.note}`}
          </Text>
        </View>
      ) : null}

      {/* Modern Grouped Set List */}
      <View style={[styles.setsBox, { backgroundColor: color("bg"), borderColor: color("border") }]}>
        {exercise.sets.map((set, setIdx) => {
          const meta = SET_TYPE_LABELS[set.type];
          const setBadgeText = meta.badge || String(set.setNumber);
          const isSpecialSet = set.type !== "normal";
          const isActive = !set.completed && set.id === firstPendingSetId;

          const badgeBg = isSpecialSet
            ? color(meta.tone, 0.16)
            : isActive
              ? color("accentSoft")
              : "transparent";
          const badgeTextColor = isSpecialSet
            ? color(meta.tone)
            : isActive
              ? color("accent")
              : color("textTertiary");

          const previousText = set.previous
            ? `Prev ${kgToDisplay(set.previous.weight)} ${weightUnit} × ${set.previous.reps}`
            : null;

          return (
            <Animated.View
              key={set.id}
              entering={listEntering}
              exiting={listExiting}
              layout={listLayout}
              style={[
                styles.setRowWrap,
                setIdx > 0 && [styles.setRowDivider, { borderTopColor: color("border") }],
                set.completed && { backgroundColor: color("success", 0.10) },
              ]}
            >
              <View style={styles.setRow}>
                {/* Set Type / Number Button */}
                <PressableScale
                  feedback="selection"
                  hitSlop={6}
                  accessibilityRole="button"
                  accessibilityLabel={`Set ${setBadgeText}, change set type or remove`}
                  onPress={() => {
                    setSetTypeTargetSetId(set.id);
                  }}
                  style={[styles.badgeBtn, { backgroundColor: badgeBg }]}
                >
                  <Text variant="subhead" weight="700" color={badgeTextColor} numeric>
                    {setBadgeText}
                  </Text>
                </PressableScale>

                {/* Weight × Reps Inline Capsules */}
                <View style={styles.inputsGroup}>
                  <NumericCapsuleInput
                    capsuleStyle={[
                      styles.capsule,
                      set.completed
                        ? styles.capsuleCompleted
                        : {
                            backgroundColor: color("surface"),
                            borderColor: isActive ? color("accent", 0.35) : color("border"),
                          },
                    ]}
                    inputStyle={styles.capsuleInput}
                    keyboardType="decimal-pad"
                    placeholder={
                      set.previous ? kgToDisplay(set.previous.weight) : "0"
                    }
                    placeholderTextColor={color("textTertiary")}
                    unitLabel={weightUnit}
                    accessibilityLabel={`Set ${set.setNumber} ${weightUnit}`}
                    valueText={set.weight > 0 ? kgToDisplay(set.weight) : ""}
                    onChangeText={(val) => {
                      updateSet(exercise.instanceId, set.id, {
                        weight: displayToKg(val),
                      });
                    }}
                  />

                  <Text variant="subhead" tone="textTertiary" style={styles.timesGlyph}>
                    ×
                  </Text>

                  <NumericCapsuleInput
                    capsuleStyle={[
                      styles.capsule,
                      set.completed
                        ? styles.capsuleCompleted
                        : {
                            backgroundColor: color("surface"),
                            borderColor: isActive ? color("accent", 0.35) : color("border"),
                          },
                    ]}
                    inputStyle={styles.capsuleInput}
                    keyboardType="number-pad"
                    placeholder={set.previous ? String(set.previous.reps) : "10"}
                    placeholderTextColor={color("textTertiary")}
                    unitLabel="reps"
                    accessibilityLabel={`Set ${set.setNumber} reps`}
                    valueText={set.reps > 0 ? String(set.reps) : ""}
                    onChangeText={(val) => {
                      updateSet(exercise.instanceId, set.id, {
                        reps: parseInt(val, 10) || 0,
                      });
                    }}
                  />
                </View>

                {/* Circular Completion Toggle */}
                <PressableScale
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: set.completed }}
                  accessibilityLabel={
                    set.completed
                      ? "Mark set not done"
                      : "Complete set"
                  }
                  style={[
                    styles.checkCircle,
                    set.completed
                      ? { backgroundColor: color("success"), borderColor: color("success") }
                      : {
                          backgroundColor: color("surface"),
                          borderColor: isActive ? color("accent") : color("border"),
                        },
                  ]}
                  hitSlop={6}
                  onPress={() => {
                    if (!set.completed) haptic.success();
                    else haptic.light();
                    toggleSetCompleted(exercise.instanceId, set.id);
                  }}
                >
                  <CheckIcon
                    size={17}
                    strokeWidth={2.5}
                    color={
                      set.completed
                        ? color("onAccent")
                        : isActive
                          ? color("accent")
                          : color("textTertiary")
                    }
                  />
                </PressableScale>
              </View>

              {previousText ? (
                <Text variant="caption" tone="textTertiary" numeric style={styles.prevHint}>
                  {previousText}
                </Text>
              ) : null}
            </Animated.View>
          );
        })}
      </View>

      {/* Sets Stepper Footer — reduce or add sets in 1 tap */}
      <View style={styles.footerRow}>
        <Text
          variant="caption"
          weight="600"
          tone={allDone ? "success" : "textSecondary"}
          numeric
        >
          {completedCount > 0
            ? `${completedCount} of ${totalSets} done`
            : totalSets === 1
              ? "1 set"
              : `${totalSets} sets`}
        </Text>

        <View style={styles.stepperGroup}>
          <PressableScale
            feedback="selection"
            hitSlop={6}
            disabled={totalSets <= 1 || !lastSet}
            accessibilityRole="button"
            accessibilityLabel="Reduce sets"
            style={[styles.stepperPill, { backgroundColor: color("fill") }]}
            onPress={() => {
              if (totalSets > 1 && lastSet) {
                removeSet(exercise.instanceId, lastSet.id);
              }
            }}
          >
            <MinusIcon size={15} color={color("text")} />
          </PressableScale>

          <PressableScale
            feedback="selection"
            hitSlop={6}
            accessibilityRole="button"
            accessibilityLabel="Add set"
            style={[styles.stepperPill, { backgroundColor: color("fill") }]}
            onPress={() => {
              addSet(exercise.instanceId);
            }}
          >
            <PlusIcon size={15} color={color("text")} />
          </PressableScale>
        </View>
      </View>

      {/* Exercise Options Modal */}
      <ModalSheet
        visible={menuVisible}
        onClose={() => {
          setMenuVisible(false);
        }}
        style={styles.menuSheet}
      >
        <Title variant="body" numberOfLines={2} style={styles.menuTitle}>
          {exercise.exerciseName}
        </Title>

        <PressableScale
          feedback="selection"
          scaleTo={0.985}
          style={styles.menuOption}
          onPress={() => {
            setMenuVisible(false);
            setDemoVisible(true);
          }}
        >
          <CirclePlayIcon size={18} color={color("text")} />
          <Text variant="body" weight="600">
            How to do it
          </Text>
        </PressableScale>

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
              Barbell plate calculator
            </Text>
          </PressableScale>
        )}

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
            Swap exercise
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
            Remove exercise
          </Text>
        </PressableScale>
      </ModalSheet>

      <ExerciseDemoSheet
        key={exercise.exerciseId}
        visible={demoVisible}
        onClose={() => {
          setDemoVisible(false);
        }}
        exerciseId={exercise.exerciseId}
        exerciseName={exercise.exerciseName}
      />

      {/* Mid-Workout Safe Swap Modal */}
      <ModalSheet
        visible={swapModalVisible}
        onClose={() => {
          setSwapModalVisible(false);
        }}
        style={styles.menuSheet}
      >
        <Title variant="body" numberOfLines={2} style={styles.menuTitle}>
          {`Alternatives for ${exercise.exerciseName}`}
        </Title>
        {swapOptions.length === 0 ? (
          <Text variant="subhead" tone="textSecondary">
            No injury-safe substitutes match your current equipment.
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
                    ? ` · ${kgToDisplay(opt.suggestedWeightKg)} ${weightUnit} est.`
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
          {targetSet ? `Set ${targetSet.setNumber}` : "Select set type"}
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
                    styles.sheetBadge,
                    { backgroundColor: color(meta.tone, 0.15) },
                  ]}
                >
                  <Text variant="caption" weight="700" color={color(meta.tone)}>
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
        {exercise.sets.length > 1 && setTypeTargetSetId ? (
          <PressableScale
            feedback="light"
            scaleTo={0.985}
            style={[
              styles.menuOption,
              { borderTopWidth: 1, borderColor: color("border") },
            ]}
            onPress={() => {
              removeSet(exercise.instanceId, setTypeTargetSetId);
              setSetTypeTargetSetId(null);
            }}
          >
            <Trash2Icon size={18} color={color("danger")} />
            <Text variant="body" weight="600" color={color("danger")}>
              Remove set
            </Text>
          </PressableScale>
        ) : null}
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
      gap: space.md,
    },
    flex1: {
      flex: 1,
      minWidth: 0,
    },
    header: {
      flexDirection: "row",
      alignItems: "flex-start",
      justifyContent: "space-between",
      gap: space.sm,
    },
    titleTrigger: {
      flex: 1,
      minWidth: 0,
      gap: 3,
    },
    menuBtn: {
      width: 36,
      height: 36,
      alignItems: "center",
      justifyContent: "center",
      flexShrink: 0,
      marginEnd: -space.xs,
      marginTop: -6,
    },
    setsBox: {
      borderRadius: radius.md,
      borderWidth: StyleSheet.hairlineWidth,
      overflow: "hidden",
    },
    setRowWrap: {
      paddingHorizontal: space.sm,
      paddingVertical: 8,
      gap: 4,
    },
    setRowDivider: {
      borderTopWidth: StyleSheet.hairlineWidth,
    },
    setRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: space.sm,
    },
    badgeBtn: {
      width: 28,
      height: 28,
      borderRadius: radius.full,
      alignItems: "center",
      justifyContent: "center",
      flexShrink: 0,
    },
    inputsGroup: {
      flex: 1,
      minWidth: 0,
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
    },
    capsule: {
      flex: 1,
      minWidth: 0,
      height: 40,
      borderRadius: radius.sm,
      borderWidth: StyleSheet.hairlineWidth,
      paddingHorizontal: space.sm,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 4,
    },
    capsuleCompleted: {
      backgroundColor: "transparent",
      borderColor: "transparent",
    },
    capsuleInput: {
      flexShrink: 1,
      minWidth: 24,
      maxWidth: 64,
      height: 38,
      color: color("text"),
      textAlign: "right",
      fontFamily: fontFamilyFor("text", 600),
      fontSize: typeScale.headline.fontSize,
      fontVariant: ["tabular-nums"],
      paddingVertical: 0,
      paddingHorizontal: 0,
      includeFontPadding: false,
      textAlignVertical: "center",
    },
    timesGlyph: {
      flexShrink: 0,
    },
    checkCircle: {
      width: 36,
      height: 36,
      borderRadius: radius.full,
      borderWidth: 1.5,
      alignItems: "center",
      justifyContent: "center",
      flexShrink: 0,
    },
    prevHint: {
      paddingStart: 36,
    },
    footerRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: space.sm,
    },
    stepperGroup: {
      flexDirection: "row",
      alignItems: "center",
      gap: space.xs,
    },
    stepperPill: {
      width: 38,
      height: 34,
      borderRadius: radius.full,
      alignItems: "center",
      justifyContent: "center",
    },
    sheetBadge: {
      width: 30,
      height: 30,
      borderRadius: radius.sm,
      alignItems: "center",
      justifyContent: "center",
    },
    menuSheet: {
      paddingHorizontal: 20,
      gap: 0,
    },
    menuTitle: {
      marginBottom: space.lg,
      textAlign: "center",
    },
    menuOption: {
      flexDirection: "row",
      alignItems: "center",
      gap: space.md,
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
