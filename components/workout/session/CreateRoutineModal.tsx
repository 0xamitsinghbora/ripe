import { PlusIcon } from "lucide-react-native";
import { useState } from "react";
import { StyleSheet, TextInput, View } from "react-native";
import { GestureHandlerRootView, ScrollView } from "react-native-gesture-handler";
import { KeyboardAvoidingView } from "react-native-keyboard-controller";
import { useSharedValue } from "react-native-reanimated";
import Button from "@/components/ui/Button";
import DayChips from "@/components/ui/DayChips";
import FullScreenModal from "@/components/ui/FullScreenModal";
import ModalHeader from "@/components/ui/ModalHeader";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import ToastProvider, { Toast } from "@/components/ui/Toast";
import { useWorkoutSession } from "@/context/WorkoutSessionContext";
import generateId from "@/lib/db/id";
import { fontFamilyFor } from "@/lib/ui/fonts";
import { haptic } from "@/lib/ui/haptics";
import { space, typeScale } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { moveItem, newTemplate, nextRoutineName } from "@/lib/workout/routineDraft";
import type { RoutineExerciseTemplate, WorkoutRoutine } from "@/lib/workout/sessionTypes";
import RoutineExerciseRow from "../routine/RoutineExerciseRow";
import RoutineExerciseSheet from "../routine/RoutineExerciseSheet";
import ExercisePickerModal from "./ExercisePickerModal";

type Props = {
  visible: boolean;
  onClose: () => void;
  onSave: (routine: WorkoutRoutine) => void;
  /** Edits this routine; a new one when left out. */
  routine?: WorkoutRoutine;
};

/** A routine exercise plus a stable key, so moving one keeps its row. */
type Item = { key: string; template: RoutineExerciseTemplate };

/** TR-13: a routine's name, its exercises in order, and the days it repeats. */
export default function CreateRoutineModal({ visible, onClose, onSave, routine }: Props) {
  return (
    <FullScreenModal
      modalVisible={visible}
      setModalVisible={(open) => {
        if (!open) onClose();
      }}
    >
      {visible ? <RoutineForm routine={routine} onClose={onClose} onSave={onSave} /> : null}
    </FullScreenModal>
  );
}

function RoutineForm({ routine, onClose, onSave }: Omit<Props, "visible">) {
  const { color } = useColors();
  const { routines } = useWorkoutSession();
  const [title, setTitle] = useState(routine?.title ?? "");
  const [items, setItems] = useState<Item[]>(() =>
    (routine?.exercises ?? []).map((template) => ({ key: generateId(), template })),
  );
  const [weekdays, setWeekdays] = useState(routine?.weekdays ?? []);
  const [isPicking, setIsPicking] = useState(false);
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const drag = { from: useSharedValue(-1), offset: useSharedValue(0) };
  const editing = items.find((it) => it.key === editingKey) ?? null;

  const update = (key: string | null, changes: Partial<RoutineExerciseTemplate>) => {
    setItems((prev) => prev.map((it) => (it.key === key ? { ...it, template: { ...it.template, ...changes } } : it)));
  };

  const save = () => {
    if (items.length === 0) {
      Toast.show({ text: "Add at least one exercise", variant: "error" });
      return;
    }
    haptic.success();
    onSave({
      ...routine,
      id: routine?.id ?? generateId(),
      title: title.trim() || nextRoutineName(routines),
      exercises: items.map((it) => it.template),
      weekdays,
    });
    onClose();
  };

  return (
    // The drag and the toast need their own hosts inside a native modal.
    <GestureHandlerRootView style={styles.flex}>
      <ModalHeader
        title={routine ? "Edit routine" : "New routine"}
        onClose={onClose}
        right={
          <Button size="sm" variant="secondary" haptics={false} onPress={save}>
            Save
          </Button>
        }
      />
      <KeyboardAvoidingView behavior="padding" style={styles.flex}>
        <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <Surface padding="none">
            <TextInput
              value={title}
              onChangeText={setTitle}
              placeholder="e.g. Pull day"
              placeholderTextColor={color("textTertiary")}
              cursorColor={color("text")} selectionColor={color("text", 0.2)}
              accessibilityLabel="Routine name"
              maxLength={60}
              returnKeyType="done"
              style={[styles.name, { color: color("text") }]}
            />
          </Surface>
          {items.length > 0 ? (
            <Surface padding="none">
              {items.map((item, index) => (
                <RoutineExerciseRow
                  key={item.key}
                  template={item.template}
                  index={index}
                  count={items.length}
                  drag={drag}
                  onMove={(from, to) => {
                    haptic.light();
                    setItems((prev) => moveItem(prev, from, to));
                  }}
                  onSets={(targetSets) => {
                    update(item.key, { targetSets });
                  }}
                  onEdit={() => {
                    setEditingKey(item.key);
                  }}
                />
              ))}
            </Surface>
          ) : null}
          <Button
            size="lg"
            variant="secondary"
            icon={<PlusIcon size={18} strokeWidth={2.4} color={color("text")} />}
            onPress={() => {
              setIsPicking(true);
            }}
          >
            Add exercise
          </Button>
          <View style={styles.repeat}>
            <Text variant="caption" weight="700" tone="textSecondary" accessibilityRole="header">
              Repeat on
            </Text>
            <DayChips value={weekdays} onChange={setWeekdays} />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      <RoutineExerciseSheet
        template={editing?.template ?? null}
        onClose={() => {
          setEditingKey(null);
        }}
        onChange={(changes) => {
          update(editingKey, changes);
        }}
        onRemove={() => {
          setItems((prev) => prev.filter((it) => it.key !== editingKey));
          setEditingKey(null);
        }}
      />
      <ExercisePickerModal
        visible={isPicking}
        onClose={() => {
          setIsPicking(false);
        }}
        onSelect={(ex) => {
          setItems((prev) => [...prev, { key: generateId(), template: newTemplate(ex) }]);
        }}
      />
      <ToastProvider />
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  body: { gap: 14, paddingVertical: space.lg, paddingHorizontal: space.xs },
  name: {
    minHeight: 60,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    fontFamily: fontFamilyFor("text", 800),
    fontSize: typeScale.title2.fontSize,
  },
  repeat: { gap: space.sm, paddingTop: space.sm },
});
