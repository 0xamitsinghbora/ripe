import React, { useMemo, useState } from "react";
import { Modal, Platform, ScrollView, StyleSheet, TextInput as RNTextInput, View } from "react-native";
import { CheckIcon, DumbbellIcon, MinusIcon, PlusIcon, Trash2Icon, XIcon } from "lucide-react-native";
import Animated from "react-native-reanimated";
import { KeyboardAvoidingView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Button from "@/components/ui/Button";
import EmptyState from "@/components/ui/EmptyState";
import PressableScale from "@/components/ui/PressableScale";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import type { ColorName } from "@/lib/ui/getColor";
import { fontFamilyFor } from "@/lib/ui/fonts";
import { haptic } from "@/lib/ui/haptics";
import { listEntering, listExiting, listLayout } from "@/lib/ui/motion";
import { gutter, minTouch, radius, routineColors, space, typeScale } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import generateId from "@/lib/db/id";
import {
  DEFAULT_REST_SECONDS,
  type RoutineExerciseTemplate,
  type WorkoutRoutine,
} from "@/lib/workout/sessionTypes";
import type { CatalogExercise } from "@/lib/workout/workoutCatalog";
import ExercisePickerModal from "./ExercisePickerModal";

type Props = {
  visible: boolean;
  onClose: () => void;
  onSave: (routine: WorkoutRoutine) => void;
};

/** A routine exercise plus a stable key, so removing one doesn't shift the inputs below. */
type Item = { key: string; template: RoutineExerciseTemplate };

type ColorFn = (name: ColorName, opacity?: number) => string;

const COLOR_SIZE = 32;

/** Hevy-style routine editor: name, notes, tag color, then exercise blocks with sets/reps/rest. */
export default function CreateRoutineModal({ visible, onClose, onSave }: Props) {
  const { color } = useColors();
  const styles = useMemo(() => makeStyles(color), [color]);
  const insets = useSafeAreaInsets();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [selectedColor, setSelectedColor] = useState<string>(routineColors[0]);
  const [items, setItems] = useState<Item[]>([]);
  const [pickerVisible, setPickerVisible] = useState(false);

  const missing = !title.trim()
    ? "Name your routine to save it."
    : items.length === 0
      ? "Add at least one exercise."
      : null;

  const addExercise = (ex: CatalogExercise) => {
    setItems((prev) => [
      ...prev,
      {
        key: generateId(),
        template: {
          exerciseId: ex.id,
          exerciseName: ex.name,
          muscleGroup: ex.muscleGroup,
          equipment: ex.equipment,
          targetSets: 3,
          targetReps: "8-12",
          restTimerSeconds: ex.defaultRestSeconds || DEFAULT_REST_SECONDS,
        },
      },
    ]);
  };

  const update = (key: string, updates: Partial<RoutineExerciseTemplate>) => {
    setItems((prev) => prev.map((it) => (it.key === key ? { ...it, template: { ...it.template, ...updates } } : it)));
  };

  const remove = (key: string) => {
    haptic.light();
    setItems((prev) => prev.filter((it) => it.key !== key));
  };

  const save = () => {
    if (missing) return;
    haptic.success();
    onSave({
      id: generateId(),
      title: title.trim(),
      description: description.trim() || undefined,
      color: selectedColor,
      exercises: items.map((it) => it.template),
    });
    onClose();
  };

  const openPicker = () => {
    setPickerVisible(true);
  };

  const topPad = Platform.OS === "android" ? insets.top + space.sm : space.lg;

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={[styles.container, { paddingTop: topPad }]}>
        <View style={styles.header}>
          <PressableScale hitSlop={4} onPress={onClose} accessibilityLabel="Close" style={styles.headerBtn}>
            <XIcon size={22} color={color("text")} />
          </PressableScale>
          <Text variant="headline" numberOfLines={1} style={styles.headerTitle}>
            New routine
          </Text>
          <Button size="sm" onPress={save} disabled={!!missing} haptics={false} style={styles.saveBtn}>
            Save
          </Button>
        </View>

        <KeyboardAvoidingView behavior="padding" style={styles.keyboardAvoid}>
        <ScrollView
          contentContainerStyle={[
            styles.content,
            { paddingBottom: Math.max(space["4xl"], insets.bottom + space["2xl"]) },
          ]}
          keyboardShouldPersistTaps="handled"
        >
          <Surface style={styles.details}>
            <RNTextInput
              style={styles.titleInput}
              placeholder="Routine name"
              placeholderTextColor={color("textTertiary")}
              value={title}
              onChangeText={setTitle}
              accessibilityLabel="Routine name"
            />
            <RNTextInput
              style={styles.notesInput}
              placeholder="Notes (optional)"
              placeholderTextColor={color("textTertiary")}
              value={description}
              onChangeText={setDescription}
              multiline
              accessibilityLabel="Notes (optional)"
            />
            <View style={styles.colorRow}>
              {routineColors.map((c) => {
                const selected = selectedColor === c;
                return (
                  <PressableScale
                    key={c}
                    hitSlop={(minTouch - COLOR_SIZE) / 2}
                    onPress={() => {
                      haptic.selection();
                      setSelectedColor(c);
                    }}
                    accessibilityRole="radio"
                    accessibilityState={{ selected }}
                    accessibilityLabel={`Color ${routineColors.indexOf(c) + 1}`}
                    style={[styles.colorDot, { backgroundColor: c }]}
                  >
                    {selected ? <CheckIcon size={16} strokeWidth={3} color={color("onColor")} /> : null}
                  </PressableScale>
                );
              })}
            </View>
          </Surface>

          <View style={styles.sectionHeader}>
            <Text variant="title2">
              Exercises{" "}
              <Text variant="title2" tone="textTertiary" numeric>
                {items.length}
              </Text>
            </Text>
          </View>

          {items.length === 0 ? (
            <EmptyState
              icon={DumbbellIcon}
              title="No exercises yet"
              message="Add the exercises this routine starts with."
            />
          ) : null}

          {items.map(({ key, template }, idx) => (
            <Animated.View key={key} entering={listEntering} exiting={listExiting} layout={listLayout}>
              <Surface padding="md" style={styles.exercise}>
                <View style={styles.exerciseHeader}>
                  <View style={[styles.indexBadge, { backgroundColor: color("fill") }]}>
                    <Text variant="caption" numeric color={selectedColor}>
                      {idx + 1}
                    </Text>
                  </View>
                  <View style={styles.flex}>
                    <Text variant="headline" numberOfLines={1}>
                      {template.exerciseName}
                    </Text>
                    <Text variant="caption" tone="textSecondary" numberOfLines={1}>
                      {template.muscleGroup} · {template.equipment}
                    </Text>
                  </View>
                  <PressableScale
                    hitSlop={8}
                    onPress={() => {
                      remove(key);
                    }}
                    accessibilityLabel={`Remove ${template.exerciseName}`}
                    style={styles.iconBtn}
                  >
                    <Trash2Icon size={18} color={color("textSecondary")} />
                  </PressableScale>
                </View>

                <View style={[styles.config, { borderTopColor: color("border") }]}>
                  <View style={styles.configItem}>
                    <Text variant="caption" tone="textSecondary">
                      Sets
                    </Text>
                    <View style={styles.stepper}>
                      <PressableScale
                        hitSlop={6}
                        onPress={() => {
                          haptic.selection();
                          update(key, { targetSets: Math.max(1, template.targetSets - 1) });
                        }}
                        accessibilityLabel="Fewer sets"
                        style={styles.stepperBtn}
                      >
                        <MinusIcon size={16} color={color("text")} />
                      </PressableScale>
                      <Text variant="headline" numeric style={styles.stepperValue}>
                        {template.targetSets}
                      </Text>
                      <PressableScale
                        hitSlop={6}
                        onPress={() => {
                          haptic.selection();
                          update(key, { targetSets: template.targetSets + 1 });
                        }}
                        accessibilityLabel="More sets"
                        style={styles.stepperBtn}
                      >
                        <PlusIcon size={16} color={color("text")} />
                      </PressableScale>
                    </View>
                  </View>

                  <View style={styles.configItem}>
                    <Text variant="caption" tone="textSecondary">
                      Reps
                    </Text>
                    <RNTextInput
                      style={styles.smallInput}
                      defaultValue={template.targetReps}
                      placeholder="8-12"
                      placeholderTextColor={color("textTertiary")}
                      accessibilityLabel="Reps"
                      onChangeText={(val) => {
                        update(key, { targetReps: val });
                      }}
                    />
                  </View>

                  <View style={styles.configItem}>
                    <Text variant="caption" tone="textSecondary">
                      Rest (s)
                    </Text>
                    <RNTextInput
                      style={styles.smallInput}
                      defaultValue={String(template.restTimerSeconds || DEFAULT_REST_SECONDS)}
                      keyboardType="number-pad"
                      placeholder={String(DEFAULT_REST_SECONDS)}
                      placeholderTextColor={color("textTertiary")}
                      accessibilityLabel="Rest (s)"
                      onChangeText={(val) => {
                        update(key, { restTimerSeconds: parseInt(val, 10) || DEFAULT_REST_SECONDS });
                      }}
                    />
                  </View>
                </View>
              </Surface>
            </Animated.View>
          ))}

          <Button
            icon={<PlusIcon size={20} color={color("onAccent")} />}
            onPress={openPicker}
          >
            Add exercise
          </Button>

          {missing ? (
            <Text variant="subhead" tone="textSecondary" style={styles.hint}>
              {missing}
            </Text>
          ) : null}
        </ScrollView>
        </KeyboardAvoidingView>

        <ExercisePickerModal
          visible={pickerVisible}
          onClose={() => {
            setPickerVisible(false);
          }}
          onSelect={addExercise}
        />
      </View>
    </Modal>
  );
}

const makeStyles = (color: ColorFn) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: color("bg"),
    },
    keyboardAvoid: {
      flex: 1,
    },
    header: {
      flexDirection: "row",
      alignItems: "center",
      gap: space.md,
      paddingHorizontal: gutter,
      paddingVertical: space.sm,
    },
    headerBtn: {
      width: 40,
      height: 40,
      borderRadius: radius.full,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: color("fill"),
    },
    headerTitle: {
      flex: 1,
      minWidth: 0,
      textAlign: "center",
    },
    saveBtn: {
      paddingHorizontal: space.lg,
      flexShrink: 0,
    },
    content: {
      padding: gutter,
      gap: space.md,
    },
    details: {
      gap: space.md,
    },
    titleInput: {
      fontFamily: fontFamilyFor("text", 600),
      fontSize: typeScale.title2.fontSize,
      lineHeight: typeScale.title2.lineHeight,
      color: color("text"),
      paddingVertical: space.xs,
      includeFontPadding: false,
    },
    notesInput: {
      fontFamily: fontFamilyFor("text", 400),
      fontSize: typeScale.body.fontSize,
      lineHeight: typeScale.body.lineHeight,
      color: color("text"),
      minHeight: 44,
      textAlignVertical: "top",
      paddingVertical: space.xs,
      includeFontPadding: false,
    },
    colorRow: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: space.md,
      paddingTop: space.xs,
    },
    colorDot: {
      width: COLOR_SIZE,
      height: COLOR_SIZE,
      borderRadius: radius.full,
      alignItems: "center",
      justifyContent: "center",
    },
    sectionHeader: {
      paddingTop: space.md,
    },
    exercise: {
      gap: space.md,
    },
    exerciseHeader: {
      flexDirection: "row",
      alignItems: "center",
      gap: space.md,
    },
    indexBadge: {
      width: 28,
      height: 28,
      borderRadius: radius.full,
      alignItems: "center",
      justifyContent: "center",
    },
    flex: {
      flex: 1,
      minWidth: 0,
    },
    iconBtn: {
      width: 32,
      height: 32,
      alignItems: "center",
      justifyContent: "center",
    },
    config: {
      flexDirection: "row",
      gap: space.md,
      paddingTop: space.md,
      borderTopWidth: StyleSheet.hairlineWidth,
    },
    configItem: {
      flex: 1,
      gap: space.xs,
    },
    stepper: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      height: 36,
      borderRadius: radius.sm,
      backgroundColor: color("fill"),
    },
    stepperBtn: {
      width: 36,
      height: 36,
      alignItems: "center",
      justifyContent: "center",
    },
    stepperValue: {
      textAlign: "center",
      minWidth: 20,
    },
    smallInput: {
      fontFamily: fontFamilyFor("text", 600),
      fontSize: typeScale.headline.fontSize,
      fontVariant: ["tabular-nums"],
      height: 36,
      borderRadius: radius.sm,
      backgroundColor: color("fill"),
      color: color("text"),
      textAlign: "center",
      textAlignVertical: "center",
      paddingVertical: 0,
      paddingHorizontal: space.xs,
      includeFontPadding: false,
    },
    hint: {
      textAlign: "center",
    },
  });
