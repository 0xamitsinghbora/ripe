import React, { useState } from "react";
import {
  StyleSheet,
  View,
  ScrollView,
  TouchableOpacity,
  Modal,
  Alert,
  TextInput as RNTextInput,
} from "react-native";
import {
  XIcon,
  CheckIcon,
  PlusIcon,
  Trash2Icon,
  ClockIcon,
  HashIcon,
} from "lucide-react-native";
import Text from "@/components/ui/Text";
import Title from "@/components/ui/Title";
import Button from "@/components/ui/Button";
import Card from "@/components/ui/Card";
import getColor from "@/lib/ui/getColor";
import { routineColors } from "@/lib/ui/tokens";
import uuidv4 from "@/lib/utils/uuidv4";
import ExercisePickerModal from "./ExercisePickerModal";
import type {
  WorkoutRoutine,
  RoutineExerciseTemplate,
} from "@/lib/workout/sessionTypes";
import type { CatalogExercise } from "@/lib/workout/workoutCatalog";
import useThemedStyles from "@/lib/ui/useThemedStyles";
import useLegacyColor from "@/lib/ui/useLegacyColor";

const COLOR_PRESETS: readonly string[] = routineColors;

type Props = {
  visible: boolean;
  onClose: () => void;
  onSave: (routine: WorkoutRoutine) => void;
  initialRoutine?: WorkoutRoutine | null;
};

export default function CreateRoutineModal({
  visible,
  onClose,
  onSave,
  initialRoutine,
}: Props) {
  const getColor = useLegacyColor();
  const styles = useThemedStyles(makeStyles);
  const [title, setTitle] = useState(initialRoutine?.title ?? "");
  const [description, setDescription] = useState(initialRoutine?.description ?? "");
  const [selectedColor, setSelectedColor] = useState(
    initialRoutine?.color ?? COLOR_PRESETS[0]
  );
  const [exercises, setExercises] = useState<RoutineExerciseTemplate[]>(
    initialRoutine?.exercises ?? []
  );
  const [pickerVisible, setPickerVisible] = useState(false);

  const handleAddExercise = (catalogEx: CatalogExercise) => {
    const newTemplate: RoutineExerciseTemplate = {
      exerciseId: catalogEx.id,
      exerciseName: catalogEx.name,
      muscleGroup: catalogEx.muscleGroup,
      equipment: catalogEx.equipment,
      targetSets: 3,
      targetReps: "8-12",
      restTimerSeconds: catalogEx.defaultRestSeconds || 90,
    };
    setExercises((prev) => [...prev, newTemplate]);
  };

  const handleRemoveExercise = (idx: number) => {
    setExercises((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleUpdateExercise = (
    idx: number,
    updates: Partial<RoutineExerciseTemplate>
  ) => {
    setExercises((prev) =>
      prev.map((ex, i) => (i === idx ? { ...ex, ...updates } : ex))
    );
  };

  const handleSave = () => {
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      Alert.alert("Routine Title Required", "Please give your routine a name.");
      return;
    }
    if (exercises.length === 0) {
      Alert.alert("No Exercises", "Please add at least one exercise to your routine.");
      return;
    }

    const routine: WorkoutRoutine = {
      id: initialRoutine?.id ?? uuidv4(),
      title: trimmedTitle,
      description: description.trim() || undefined,
      color: selectedColor,
      exercises,
    };

    onSave(routine);
    onClose();
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <View style={styles.container}>
        {/* Top Header */}
        <View style={styles.header}>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="Close" style={styles.closeBtn} onPress={onClose}>
            <XIcon size={22} color={getColor("foreground")} />
          </TouchableOpacity>
          <Title size="18">
            {initialRoutine ? "Edit Routine" : "New Routine"}
          </Title>
          <TouchableOpacity style={styles.saveBtn} onPress={handleSave}>
            <Text size="14" weight="700" color={getColor("onAccent")}>
              Save
            </Text>
          </TouchableOpacity>
        </View>

        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          {/* Routine Title & Description Card */}
          <Card style={styles.sectionCard}>
            <Text size="12" weight="700" color={getColor("mutedForeground")} style={styles.inputLabel}>
              ROUTINE NAME
            </Text>
            <RNTextInput
              style={styles.textInput}
              placeholder="e.g., Push Day (Chest & Shoulders)"
              placeholderTextColor={getColor("mutedForeground")}
              value={title}
              onChangeText={setTitle}
            />

            <Text size="12" weight="700" color={getColor("mutedForeground")} style={[styles.inputLabel, { marginTop: 14 }]}>
              DESCRIPTION / NOTES (OPTIONAL)
            </Text>
            <RNTextInput
              style={[styles.textInput, { height: 60, textAlignVertical: "top" }]}
              placeholder="e.g., Focus on progressive overload on bench press"
              placeholderTextColor={getColor("mutedForeground")}
              value={description}
              onChangeText={setDescription}
              multiline
            />

            {/* Accent Color Chooser */}
            <Text size="12" weight="700" color={getColor("mutedForeground")} style={[styles.inputLabel, { marginTop: 14 }]}>
              ROUTINE COLOR
            </Text>
            <View style={styles.colorRow}>
              {COLOR_PRESETS.map((color) => {
                const isSelected = selectedColor === color;
                return (
                  <TouchableOpacity hitSlop={6}
                    key={color}
                    style={[
                      styles.colorCircle,
                      { backgroundColor: color },
                      isSelected && styles.colorCircleSelected,
                    ]}
                    onPress={() => setSelectedColor(color)}
                  >
                    {isSelected && <CheckIcon size={16} color={getColor("onColor")} strokeWidth={3} />}
                  </TouchableOpacity>
                );
              })}
            </View>
          </Card>

          {/* Exercises Header */}
          <View style={styles.exercisesHeaderRow}>
            <Title size="16">Exercises ({exercises.length})</Title>
            <TouchableOpacity
              style={styles.addExerciseHeaderBtn}
              onPress={() => setPickerVisible(true)}
            >
              <PlusIcon size={16} color={getColor("primary")} />
              <Text size="14" weight="700" color={getColor("primary")}>
                Add Exercise
              </Text>
            </TouchableOpacity>
          </View>

          {/* Exercises List */}
          {exercises.map((template, idx) => (
            <Card key={`routine-ex-${idx}`} style={styles.exerciseCard}>
              <View style={styles.exerciseCardHeader}>
                <View style={styles.exerciseIndexBadge}>
                  <Text size="12" weight="700" color={selectedColor}>
                    {idx + 1}
                  </Text>
                </View>
                <View style={styles.exerciseTitleInfo}>
                  <Title size="16">{template.exerciseName}</Title>
                  <Text size="12" color={getColor("mutedForeground")}>
                    {template.muscleGroup} • {template.equipment}
                  </Text>
                </View>
                <TouchableOpacity accessibilityRole="button" accessibilityLabel="Remove exercise"
                  style={styles.removeExBtn}
                  onPress={() => handleRemoveExercise(idx)}
                >
                  <Trash2Icon size={18} color={getColor("destructive")} />
                </TouchableOpacity>
              </View>

              <View style={styles.exerciseConfigRow}>
                {/* Sets Stepper */}
                <View style={styles.configItem}>
                  <View style={styles.configLabelRow}>
                    <HashIcon size={12} color={getColor("mutedForeground")} />
                    <Text size="12" weight="600" color={getColor("mutedForeground")}>
                      Sets
                    </Text>
                  </View>
                  <View style={styles.stepperContainer}>
                    <TouchableOpacity
                      style={styles.stepperBtn}
                      onPress={() =>
                        handleUpdateExercise(idx, {
                          targetSets: Math.max(1, template.targetSets - 1),
                        })
                      }
                    >
                      <Text size="14" weight="700">
                        -
                      </Text>
                    </TouchableOpacity>
                    <Text size="14" weight="700" style={styles.stepperValue}>
                      {template.targetSets}
                    </Text>
                    <TouchableOpacity
                      style={styles.stepperBtn}
                      onPress={() =>
                        handleUpdateExercise(idx, {
                          targetSets: template.targetSets + 1,
                        })
                      }
                    >
                      <Text size="14" weight="700">
                        +
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>

                {/* Target Reps */}
                <View style={styles.configItem}>
                  <Text size="12" weight="600" color={getColor("mutedForeground")}>
                    Target Reps
                  </Text>
                  <RNTextInput
                    style={styles.smallInput}
                    defaultValue={template.targetReps}
                    placeholder="8-12"
                    placeholderTextColor={getColor("mutedForeground")}
                    onChangeText={(val) =>
                      handleUpdateExercise(idx, { targetReps: val })
                    }
                  />
                </View>

                {/* Rest Seconds */}
                <View style={styles.configItem}>
                  <View style={styles.configLabelRow}>
                    <ClockIcon size={12} color={getColor("mutedForeground")} />
                    <Text size="12" weight="600" color={getColor("mutedForeground")}>
                      Rest
                    </Text>
                  </View>
                  <RNTextInput
                    style={styles.smallInput}
                    defaultValue={String(template.restTimerSeconds || 90)}
                    keyboardType="number-pad"
                    placeholder="90"
                    placeholderTextColor={getColor("mutedForeground")}
                    onChangeText={(val) =>
                      handleUpdateExercise(idx, {
                        restTimerSeconds: parseInt(val, 10) || 90,
                      })
                    }
                  />
                </View>
              </View>
            </Card>
          ))}

          {/* Big Add Exercise Button */}
          <TouchableOpacity
            style={styles.bigAddBtn}
            activeOpacity={0.85}
            onPress={() => setPickerVisible(true)}
          >
            <PlusIcon size={20} color={getColor("onAccent")} strokeWidth={2.5} />
            <Text size="16" weight="700" color={getColor("onAccent")}>
              Add Exercise to Routine
            </Text>
          </TouchableOpacity>
        </ScrollView>

        {/* Exercise Picker Modal */}
        <ExercisePickerModal
          visible={pickerVisible}
          onClose={() => setPickerVisible(false)}
          onSelect={handleAddExercise}
        />
      </View>
    </Modal>
  );
}

const makeStyles = () =>
  StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: getColor("background"),
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: getColor("secondary"),
  },
  closeBtn: {
    padding: 6,
  },
  saveBtn: {
    backgroundColor: getColor("primary"),
    paddingHorizontal: 18,
    paddingVertical: 8,
    borderRadius: 20,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 40,
  },
  sectionCard: {
    padding: 16,
    borderRadius: 16,
    marginBottom: 20,
    backgroundColor: getColor("base"),
  },
  inputLabel: {
    marginBottom: 6,
    letterSpacing: 0.5,
  },
  textInput: {
    backgroundColor: getColor("secondary"),
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 16,
    color: getColor("foreground"),
  },
  colorRow: {
    flexDirection: "row",
    gap: 12,
    marginTop: 6,
  },
  colorCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  colorCircleSelected: {
    borderWidth: 3,
    borderColor: getColor("onColor"),
  },
  exercisesHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  addExerciseHeaderBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  exerciseCard: {
    padding: 14,
    borderRadius: 16,
    marginBottom: 12,
    backgroundColor: getColor("base"),
  },
  exerciseCardHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 12,
  },
  exerciseIndexBadge: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: getColor("secondary"),
    alignItems: "center",
    justifyContent: "center",
    marginRight: 10,
  },
  exerciseTitleInfo: {
    flex: 1,
  },
  removeExBtn: {
    padding: 6,
  },
  exerciseConfigRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: getColor("secondary"),
  },
  configItem: {
    flex: 1,
    gap: 4,
  },
  configLabelRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  stepperContainer: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: getColor("secondary"),
    borderRadius: 8,
    justifyContent: "space-between",
    paddingHorizontal: 4,
    height: 36,
  },
  stepperBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  stepperValue: {
    minWidth: 20,
    textAlign: "center",
  },
  smallInput: {
    backgroundColor: getColor("secondary"),
    borderRadius: 8,
    height: 36,
    paddingHorizontal: 8,
    textAlign: "center",
    fontSize: 14,
    color: getColor("foreground"),
  },
  bigAddBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: getColor("primary"),
    paddingVertical: 14,
    borderRadius: 16,
    marginTop: 8,
  },
});
