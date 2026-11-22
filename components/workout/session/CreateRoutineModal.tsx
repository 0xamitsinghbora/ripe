import React, { useState } from "react";
import { Modal, ScrollView, StyleSheet, TextInput as RNTextInput, View } from "react-native";
import { CheckIcon, DumbbellIcon, MinusIcon, PlusIcon, Trash2Icon, XIcon } from "lucide-react-native";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Button from "@/components/ui/Button";
import EmptyState from "@/components/ui/EmptyState";
import PressableScale from "@/components/ui/PressableScale";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import type { ColorName } from "@/lib/ui/getColor";
import { haptic } from "@/lib/ui/haptics";
import { listEntering, listExiting, listLayout } from "@/lib/ui/motion";
import { gutter, minTouch, radius, routineColors, space, typeScale } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import uuidv4 from "@/lib/utils/uuidv4";
import type { RoutineExerciseTemplate, WorkoutRoutine } from "@/lib/workout/sessionTypes";
import type { CatalogExercise } from "@/lib/workout/workoutCatalog";
import ExercisePickerModal from "./ExercisePickerModal";
import { useTranslation } from "@/lib/i18n";

type Props = {
  visible: boolean;
  onClose: () => void;
  onSave: (routine: WorkoutRoutine) => void;
  initialRoutine?: WorkoutRoutine | null;
};

/** A routine exercise plus a stable key, so removing one doesn't shift the inputs below. */
type Item = { key: string; template: RoutineExerciseTemplate };

type ColorFn = (name: ColorName, opacity?: number) => string;

const COLOR_SIZE = 32;

/** Hevy-style routine editor: name, notes, tag color, then exercise blocks with sets/reps/rest. */
export default function CreateRoutineModal({ visible, onClose, onSave, initialRoutine }: Props) {
  const { t } = useTranslation();
  const { color } = useColors();
  const styles = makeStyles(color);
  const insets = useSafeAreaInsets();
  const [title, setTitle] = useState(initialRoutine?.title ?? "");
  const [description, setDescription] = useState(initialRoutine?.description ?? "");
  const [selectedColor, setSelectedColor] = useState<string>(initialRoutine?.color ?? routineColors[0]);
  const [items, setItems] = useState<Item[]>(
    () => initialRoutine?.exercises.map((template) => ({ key: uuidv4(), template })) ?? [],
  );
  const [pickerVisible, setPickerVisible] = useState(false);

  const missing = !title.trim()
    ? t("routine.needName")
    : items.length === 0
      ? t("routine.needExercise")
      : null;

  const addExercise = (ex: CatalogExercise) => {
    setItems((prev) => [
      ...prev,
      {
        key: uuidv4(),
        template: {
          exerciseId: ex.id,
          exerciseName: ex.name,
          muscleGroup: ex.muscleGroup,
          equipment: ex.equipment,
          targetSets: 3,
          targetReps: "8-12",
          restTimerSeconds: ex.defaultRestSeconds || 90,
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
      id: initialRoutine?.id ?? uuidv4(),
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

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={[styles.container, { paddingTop: insets.top }]}>
        <View style={styles.header}>
          <PressableScale hitSlop={4} onPress={onClose} accessibilityLabel={t("common.close")} style={styles.headerBtn}>
            <XIcon size={22} color={color("text")} />
          </PressableScale>
          <Text variant="headline" style={styles.headerTitle}>
            {initialRoutine ? t("routine.edit") : t("routine.new")}
          </Text>
          <Button size="sm" onPress={save} disabled={!!missing} haptics={false} style={styles.saveBtn}>
            {t("common.save")}
          </Button>
        </View>

        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <Surface style={styles.details}>
            <RNTextInput
              style={styles.titleInput}
              placeholder={t("routine.name")}
              placeholderTextColor={color("textTertiary")}
              value={title}
              onChangeText={setTitle}
              accessibilityLabel={t("routine.name")}
            />
            <RNTextInput
              style={styles.notesInput}
              placeholder={t("routine.notes")}
              placeholderTextColor={color("textTertiary")}
              value={description}
              onChangeText={setDescription}
              multiline
              accessibilityLabel={t("routine.notes")}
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
              title={t("routine.noExercises")}
              message={t("routine.noExercisesMsg")}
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
                    <Text variant="caption" tone="textSecondary">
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
                      {t("session.sets")}
                    </Text>
                    <View style={styles.stepper}>
                      <PressableScale
                        hitSlop={6}
                        onPress={() => {
                          haptic.selection();
                          update(key, { targetSets: Math.max(1, template.targetSets - 1) });
                        }}
                        accessibilityLabel={t("routine.fewerSets")}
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
                        accessibilityLabel={t("routine.moreSets")}
                        style={styles.stepperBtn}
                      >
                        <PlusIcon size={16} color={color("text")} />
                      </PressableScale>
                    </View>
                  </View>

                  <View style={styles.configItem}>
                    <Text variant="caption" tone="textSecondary">
                      {t("session.reps")}
                    </Text>
                    <RNTextInput
                      style={styles.smallInput}
                      defaultValue={template.targetReps}
                      placeholder="8-12"
                      placeholderTextColor={color("textTertiary")}
                      accessibilityLabel={t("session.reps")}
                      onChangeText={(val) => {
                        update(key, { targetReps: val });
                      }}
                    />
                  </View>

                  <View style={styles.configItem}>
                    <Text variant="caption" tone="textSecondary">
                      {t("routine.restSeconds")}
                    </Text>
                    <RNTextInput
                      style={styles.smallInput}
                      defaultValue={String(template.restTimerSeconds || 90)}
                      keyboardType="number-pad"
                      placeholder="90"
                      placeholderTextColor={color("textTertiary")}
                      accessibilityLabel={t("routine.restSeconds")}
                      onChangeText={(val) => {
                        update(key, { restTimerSeconds: parseInt(val, 10) || 90 });
                      }}
                    />
                  </View>
                </View>
              </Surface>
            </Animated.View>
          ))}

          <Button onPress={openPicker}>
            <View style={styles.inline}>
              <PlusIcon size={20} color={color("onAccent")} />
              <Text variant="headline" tone="onAccent">
                {t("session.addExercise")}
              </Text>
            </View>
          </Button>

          {missing ? (
            <Text variant="subhead" tone="textSecondary" style={styles.hint}>
              {missing}
            </Text>
          ) : null}
        </ScrollView>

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
      textAlign: "center",
    },
    saveBtn: {
      paddingHorizontal: space.lg,
    },
    content: {
      padding: gutter,
      paddingBottom: space["3xl"],
      gap: space.md,
    },
    details: {
      gap: space.md,
    },
    titleInput: {
      ...typeScale.title2,
      color: color("text"),
      paddingVertical: space.xs,
    },
    notesInput: {
      ...typeScale.body,
      color: color("text"),
      minHeight: 44,
      textAlignVertical: "top",
      paddingVertical: space.xs,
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
      ...typeScale.headline,
      height: 36,
      borderRadius: radius.sm,
      backgroundColor: color("fill"),
      color: color("text"),
      textAlign: "center",
      paddingVertical: 0,
    },
    inline: {
      flexDirection: "row",
      alignItems: "center",
      gap: space.sm,
    },
    hint: {
      textAlign: "center",
    },
  });
