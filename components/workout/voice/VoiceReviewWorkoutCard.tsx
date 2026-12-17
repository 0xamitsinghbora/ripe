import React, { useMemo, useState } from "react";
import {
  Pressable,
  StyleSheet,
  TextInput as RNTextInput,
  View,
} from "react-native";
import {
  ArrowLeftRightIcon,
  CheckIcon,
  MessageSquareTextIcon,
  PlusIcon,
  SparklesIcon,
  Trash2Icon,
  TriangleAlertIcon,
} from "lucide-react-native";
import Button from "@/components/ui/Button";
import PressableScale from "@/components/ui/PressableScale";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import { Toast } from "@/components/ui/Toast";
import ExercisePickerModal from "@/components/workout/session/ExercisePickerModal";
import type { CatalogExercise } from "@/lib/workout/workoutCatalog";
import { saveVoiceExerciseAlias } from "@/lib/workout/voiceWorkoutStorage";
import { fontFamilyFor } from "@/lib/ui/fonts";
import { haptic } from "@/lib/ui/haptics";
import { minTouch, radius, space, typeScale } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import {
  VOICE_WORKOUT_SET_TYPES,
  type VoiceWorkoutExercise,
  type VoiceWorkoutParseResponse,
  type VoiceWorkoutSet,
  type VoiceWorkoutSetType,
} from "@/shared/api";
import type { WeightUnit } from "@/shared/domain";
import { parseLocaleFloat } from "@/shared/math";

type Props = {
  workout: VoiceWorkoutParseResponse;
  preferredUnit: WeightUnit;
  onChange: (next: VoiceWorkoutParseResponse) => void;
  onSave: () => void;
  onBackToTranscript: () => void;
};


function setTypeBadge(type: VoiceWorkoutSetType, setNumber: number): { label: string; tone: "default" | "warning" | "accent" | "danger" } {
  if (type === "warmup") return { label: "W", tone: "warning" };
  if (type === "dropset") return { label: "D", tone: "accent" };
  if (type === "failure") return { label: "F", tone: "danger" };
  return { label: String(setNumber), tone: "default" };
}

export default function VoiceReviewWorkoutCard({
  workout,
  preferredUnit,
  onChange,
  onSave,
  onBackToTranscript,
}: Props) {
  const { color } = useColors();
  const [pickerExIndex, setPickerExIndex] = useState<number | null>(null);
  const [editingNoteKey, setEditingNoteKey] = useState<string | null>(null);

  const totalSets = useMemo(
    () => workout.exercises.reduce((sum, ex) => sum + ex.sets.length, 0),
    [workout.exercises],
  );

  const updateExercise = (exIndex: number, updater: (ex: VoiceWorkoutExercise) => VoiceWorkoutExercise) => {
    onChange({
      ...workout,
      exercises: workout.exercises.map((ex, idx) => (idx === exIndex ? updater(ex) : ex)),
    });
  };

  const removeExercise = (exIndex: number) => {
    haptic.light();
    onChange({
      ...workout,
      exercises: workout.exercises.filter((_, idx) => idx !== exIndex),
    });
  };

  const updateSet = (exIndex: number, setIndex: number, patch: Partial<VoiceWorkoutSet>) => {
    updateExercise(exIndex, (ex) => ({
      ...ex,
      sets: ex.sets.map((s, idx) => (idx === setIndex ? { ...s, ...patch } : s)),
    }));
  };

  const addSet = (exIndex: number) => {
    haptic.selection();
    updateExercise(exIndex, (ex) => {
      const prev = ex.sets.at(-1);
      const nextSet: VoiceWorkoutSet = {
        set_number: ex.sets.length + 1,
        set_type: "working",
        weight: prev?.weight ?? 0,
        unit: prev?.unit ?? preferredUnit,
        reps: prev?.reps ?? 10,
        rpe: prev?.rpe ?? null,
        notes: null,
      };
      return { ...ex, sets: [...ex.sets, nextSet] };
    });
  };

  const removeSet = (exIndex: number, setIndex: number) => {
    haptic.light();
    updateExercise(exIndex, (ex) => {
      const filtered = ex.sets
        .filter((_, idx) => idx !== setIndex)
        .map((s, idx) => ({ ...s, set_number: idx + 1 }));
      return { ...ex, sets: filtered };
    });
  };

  const cycleSetType = (exIndex: number, setIndex: number, current: VoiceWorkoutSetType) => {
    haptic.selection();
    const nextIdx = (VOICE_WORKOUT_SET_TYPES.indexOf(current) + 1) % VOICE_WORKOUT_SET_TYPES.length;
    updateSet(exIndex, setIndex, { set_type: VOICE_WORKOUT_SET_TYPES[nextIdx] });
  };

  const handleRemapExercise = (picked: CatalogExercise) => {
    if (pickerExIndex === null) return;
    const target = workout.exercises.at(pickerExIndex);
    if (target) {
      const spokenKey = target.raw_name || target.normalized_name;
      if (spokenKey && spokenKey.toLowerCase() !== picked.name.toLowerCase()) {
        saveVoiceExerciseAlias(spokenKey, picked.name);
        Toast.show({
          text: `Remembered “${spokenKey}” → ${picked.name}`,
          variant: "success",
        });
      }
      updateExercise(pickerExIndex, (ex) => ({
        ...ex,
        normalized_name: picked.name,
        exercise_id: picked.id,
        muscle_group: picked.muscleGroup,
        equipment: picked.equipment,
      }));
    }
    setPickerExIndex(null);
  };

  const handleAddExercise = (picked: CatalogExercise) => {
    const newEx: VoiceWorkoutExercise = {
      raw_name: picked.name,
      normalized_name: picked.name,
      exercise_id: picked.id,
      muscle_group: picked.muscleGroup,
      equipment: picked.equipment,
      sets: [
        {
          set_number: 1,
          set_type: "working",
          weight: 0,
          unit: preferredUnit,
          reps: 10,
          rpe: null,
          notes: null,
        },
      ],
    };
    onChange({
      ...workout,
      exercises: [...workout.exercises, newEx],
    });
  };

  return (
    <View style={styles.root}>
      {/* Summary Header Card */}
      <Surface style={styles.card}>
        <View style={styles.summaryTop}>
          <View style={styles.flex}>
            <View style={styles.sourceRow}>
              <SparklesIcon size={13} color={color("accent")} />
              <Text variant="caption" tone="accent" weight="600">
                {workout.generatedByModel ? "AI Parsed" : "Offline parsed"}
              </Text>
              <Text variant="caption" tone="textTertiary" numeric>
                • {workout.workout_date}
              </Text>
            </View>
            <RNTextInput
              value={workout.workout_title ?? "Voice workout"}
              onChangeText={(text) => {
                onChange({ ...workout, workout_title: text });
              }}
              placeholder="Voice workout"
              placeholderTextColor={color("textTertiary")}
              style={[styles.titleInput, { color: color("text") }]}
            />
          </View>
        </View>

        <RNTextInput
          value={workout.overall_notes ?? ""}
          onChangeText={(text) => {
            onChange({ ...workout, overall_notes: text.trim() ? text : null });
          }}
          placeholder="Session notes (energy, duration, etc.)"
          placeholderTextColor={color("textTertiary")}
          multiline
          style={[
            styles.overallNotesInput,
            { color: color("text"), backgroundColor: color("fill") },
          ]}
        />
      </Surface>

      {/* Ambiguities Banner */}
      {workout.ambiguities.length > 0 ? (
        <Surface
          style={[
            styles.ambiguityCard,
            { backgroundColor: color("warning", 0.12), borderColor: color("warning", 0.35) },
          ]}
        >
          <View style={styles.ambiguityHeader}>
            <TriangleAlertIcon size={16} color={color("warning")} />
            <Text variant="subhead" weight="600" color={color("warning")}>
              Check assumptions
            </Text>
          </View>
          {workout.ambiguities.map((item, idx) => (
            <Text key={`amb-${idx}`} variant="caption" tone="textSecondary" style={styles.ambiguityLine}>
              • {item}
            </Text>
          ))}
        </Surface>
      ) : null}

      {/* Exercise Cards */}
      {workout.exercises.map((ex, exIdx) => (
        <Surface key={`voice-ex-${exIdx}-${ex.normalized_name}`} style={styles.card}>
          <View style={styles.exHeader}>
            <PressableScale
              feedback="light"
              onPress={() => {
                setPickerExIndex(exIdx);
              }}
              style={styles.exTitleTouch}
              accessibilityRole="button"
              accessibilityLabel="Tap to remap exercise"
            >
              <View style={styles.flex}>
                <View style={styles.exNameRow}>
                  <Text variant="headline" style={styles.flexShrink}>
                    {ex.normalized_name}
                  </Text>
                  <ArrowLeftRightIcon size={14} color={color("accent")} />
                </View>
                <Text variant="caption" tone="textSecondary">
                  {[ex.muscle_group, ex.equipment].filter(Boolean).join(" • ") || "Tap to remap exercise"}
                  {ex.raw_name && ex.raw_name.toLowerCase() !== ex.normalized_name.toLowerCase()
                    ? `  ·  “${ex.raw_name}”`
                    : ""}
                </Text>
              </View>
            </PressableScale>

            <PressableScale
              feedback="light"
              hitSlop={8}
              onPress={() => {
                removeExercise(exIdx);
              }}
              accessibilityRole="button"
              accessibilityLabel="Delete"
              style={styles.iconBtn}
            >
              <Trash2Icon size={17} color={color("textTertiary")} />
            </PressableScale>
          </View>

          {/* Table Header */}
          <View style={styles.tableHeader}>
            <Text variant="caption" tone="textTertiary" style={styles.colSet}>
              SET
            </Text>
            <Text variant="caption" tone="textTertiary" style={styles.colNum}>
              {preferredUnit.toUpperCase()}
            </Text>
            <Text variant="caption" tone="textTertiary" style={styles.colNum}>
              REPS
            </Text>
            <Text variant="caption" tone="textTertiary" style={styles.colRpe}>
              RPE
            </Text>
            <View style={styles.colActions} />
          </View>

          {ex.sets.map((s, setIdx) => {
            const badge = setTypeBadge(s.set_type, s.set_number);
            const noteKey = `${exIdx}-${setIdx}`;
            const isEditingNote = editingNoteKey === noteKey || Boolean(s.notes);
            const badgeBg =
              badge.tone === "warning"
                ? color("warning", 0.16)
                : badge.tone === "accent"
                  ? color("accent", 0.16)
                  : badge.tone === "danger"
                    ? color("danger", 0.16)
                    : color("fill");
            const badgeText =
              badge.tone === "default" ? color("text") : color(badge.tone);

            return (
              <View key={`set-${exIdx}-${setIdx}`} style={styles.setWrapper}>
                <View style={styles.setRow}>
                  <Pressable
                    onPress={() => {
                      cycleSetType(exIdx, setIdx, s.set_type);
                    }}
                    style={[styles.setBadge, { backgroundColor: badgeBg }]}
                    accessibilityRole="button"
                    accessibilityLabel="Tap to cycle set type"
                  >
                    <Text variant="caption" weight="700" color={badgeText} numeric>
                      {badge.label}
                    </Text>
                  </Pressable>

                  <RNTextInput
                    keyboardType="decimal-pad"
                    value={s.weight > 0 ? String(s.weight) : ""}
                    placeholder="0"
                    placeholderTextColor={color("textTertiary")}
                    onChangeText={(val) => {
                      const num = parseLocaleFloat(val);
                      updateSet(exIdx, setIdx, {
                        weight: Number.isFinite(num) && num >= 0 ? num : 0,
                        unit: preferredUnit,
                      });
                    }}
                    style={[styles.numInput, { color: color("text"), backgroundColor: color("fill") }]}
                  />

                  <RNTextInput
                    keyboardType="number-pad"
                    value={s.reps > 0 ? String(s.reps) : ""}
                    placeholder="0"
                    placeholderTextColor={color("textTertiary")}
                    onChangeText={(val) => {
                      const num = parseInt(val, 10);
                      updateSet(exIdx, setIdx, { reps: Number.isFinite(num) && num > 0 ? num : 1 });
                    }}
                    style={[styles.numInput, { color: color("text"), backgroundColor: color("fill") }]}
                  />

                  <RNTextInput
                    keyboardType="decimal-pad"
                    value={s.rpe !== null ? String(s.rpe) : ""}
                    placeholder="–"
                    placeholderTextColor={color("textTertiary")}
                    onChangeText={(val) => {
                      const cleaned = val.trim();
                      if (!cleaned) {
                        updateSet(exIdx, setIdx, { rpe: null });
                        return;
                      }
                      const num = parseLocaleFloat(cleaned);
                      if (Number.isFinite(num)) {
                        updateSet(exIdx, setIdx, { rpe: Math.min(10, Math.max(1, num)) });
                      }
                    }}
                    style={[styles.rpeInput, { color: color("text"), backgroundColor: color("fill") }]}
                  />

                  <View style={styles.colActions}>
                    <PressableScale
                      feedback="selection"
                      hitSlop={6}
                      onPress={() => {
                        setEditingNoteKey(editingNoteKey === noteKey ? null : noteKey);
                      }}
                      style={styles.smallBtn}
                    >
                      <MessageSquareTextIcon
                        size={15}
                        color={s.notes ? color("warning") : color("textTertiary")}
                      />
                    </PressableScale>
                    {ex.sets.length > 1 ? (
                      <PressableScale
                        feedback="light"
                        hitSlop={6}
                        onPress={() => {
                          removeSet(exIdx, setIdx);
                        }}
                        style={styles.smallBtn}
                      >
                        <Trash2Icon size={14} color={color("textTertiary")} />
                      </PressableScale>
                    ) : null}
                  </View>
                </View>

                {isEditingNote ? (
                  <RNTextInput
                    value={s.notes ?? ""}
                    onChangeText={(text) => {
                      updateSet(exIdx, setIdx, { notes: text.trim() ? text : null });
                    }}
                    placeholder="Add set note (e.g. shoulder tight)"
                    placeholderTextColor={color("textTertiary")}
                    style={[
                      styles.setNoteInput,
                      {
                        color: color("text"),
                        backgroundColor: s.notes ? color("warning", 0.1) : color("fill"),
                      },
                    ]}
                  />
                ) : null}
              </View>
            );
          })}

          <PressableScale
            feedback="selection"
            onPress={() => {
              addSet(exIdx);
            }}
            style={[styles.addSetBtn, { backgroundColor: color("fill") }]}
          >
            <PlusIcon size={15} color={color("text")} />
            <Text variant="subhead" weight="600">
              Add set
            </Text>
          </PressableScale>
        </Surface>
      ))}

      {/* Add Missed Exercise */}
      <Button
        variant="secondary"
        icon={<PlusIcon size={16} color={color("text")} />}
        onPress={() => {
          setPickerExIndex(-1);
        }}
      >
        Add exercise
      </Button>

      {/* Save / Edit Transcript Footer Actions */}
      <View style={styles.actions}>
        <Button
          icon={<CheckIcon size={18} color={color("onAccent")} />}
          onPress={onSave}
          disabled={workout.exercises.length === 0 || totalSets === 0}
        >
          {`Save Workout (${totalSets} sets)`}
        </Button>

        <Button variant="ghost" onPress={onBackToTranscript}>
          Edit transcript
        </Button>
      </View>

      <ExercisePickerModal
        visible={pickerExIndex !== null}
        onClose={() => {
          setPickerExIndex(null);
        }}
        onSelect={(picked) => {
          if (pickerExIndex === -1) {
            handleAddExercise(picked);
            setPickerExIndex(null);
          } else {
            handleRemapExercise(picked);
          }
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    gap: space.md,
  },
  card: {
    gap: space.md,
  },
  summaryTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  flex: {
    flex: 1,
    minWidth: 0,
  },
  flexShrink: {
    flexShrink: 1,
  },
  sourceRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
    marginBottom: space.xs,
  },
  titleInput: {
    fontFamily: fontFamilyFor("text", 700),
    fontSize: typeScale.title2.fontSize,
    lineHeight: typeScale.title2.lineHeight,
    paddingVertical: 2,
    includeFontPadding: false,
  },
  overallNotesInput: {
    borderRadius: radius.md,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    fontFamily: fontFamilyFor("text", 400),
    fontSize: typeScale.subhead.fontSize,
    lineHeight: typeScale.subhead.lineHeight,
    minHeight: 42,
    includeFontPadding: false,
  },
  ambiguityCard: {
    gap: space.xs,
    borderWidth: 1,
  },
  ambiguityHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
  },
  ambiguityLine: {
    lineHeight: 18,
  },
  exHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space.sm,
  },
  exTitleTouch: {
    flex: 1,
    minWidth: 0,
  },
  exNameRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
  },
  iconBtn: {
    minWidth: minTouch,
    minHeight: minTouch,
    alignItems: "center",
    justifyContent: "center",
  },
  tableHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    paddingHorizontal: space.xs,
  },
  colSet: {
    width: 34,
    textAlign: "center",
  },
  colNum: {
    flex: 1,
    textAlign: "center",
  },
  colRpe: {
    width: 54,
    textAlign: "center",
  },
  colActions: {
    width: 56,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-end",
    gap: space.xs,
  },
  setWrapper: {
    gap: space.xs,
  },
  setRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
  },
  setBadge: {
    width: 34,
    height: 36,
    borderRadius: radius.sm,
    alignItems: "center",
    justifyContent: "center",
  },
  numInput: {
    flex: 1,
    height: 38,
    borderRadius: radius.sm,
    textAlign: "center",
    textAlignVertical: "center",
    fontFamily: fontFamilyFor("text", 600),
    fontSize: typeScale.subhead.fontSize,
    fontVariant: ["tabular-nums"],
    paddingVertical: 0,
    includeFontPadding: false,
  },
  rpeInput: {
    width: 54,
    height: 38,
    borderRadius: radius.sm,
    textAlign: "center",
    textAlignVertical: "center",
    fontFamily: fontFamilyFor("text", 600),
    fontSize: typeScale.subhead.fontSize,
    fontVariant: ["tabular-nums"],
    paddingVertical: 0,
    includeFontPadding: false,
  },
  smallBtn: {
    padding: space.xs,
  },
  setNoteInput: {
    borderRadius: radius.sm,
    paddingHorizontal: space.sm,
    paddingVertical: 6,
    fontFamily: fontFamilyFor("text", 400),
    fontSize: typeScale.caption.fontSize,
    lineHeight: typeScale.caption.lineHeight,
    includeFontPadding: false,
  },
  addSetBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: space.xs,
    borderRadius: radius.md,
    paddingVertical: space.sm,
  },
  actions: {
    gap: space.sm,
    paddingTop: space.sm,
  },
});
