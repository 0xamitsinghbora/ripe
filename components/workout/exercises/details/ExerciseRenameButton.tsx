import Button from "@/components/workout/ui/Button";
import Description from "@/components/workout/ui/Description";
import TextInput, { TextInputHandle } from "@/components/workout/ui/TextInput";
import Title from "@/components/workout/ui/Title";
import { useWorkoutContext } from "@/context/WorkoutContext";
import { Exercise } from "@/zod/schemas/workout/ExerciseSchema";
import { PencilIcon } from "lucide-react-native";
import { ScreenHeaderButton } from "@/components/ui/screen/ScreenHeader";
import { useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { z } from "zod";
import { Toast } from "@/components/ui/Toast";
import FullScreenModal from "@/components/workout/ui/FullScreenModal";
import { useTranslation } from "@/lib/i18n";

type Props = {
  exercise: Exercise;
}

/** Header pencil button + full-screen form to rename an exercise. */
export default function ExerciseRenameButton({ exercise }: Props) {
  const { t } = useTranslation();
  const { workoutData, setWorkoutData } = useWorkoutContext();

  const [modalVisible, setModalVisible] = useState(false);
  const [name, setName] = useState(exercise.name);

  const inputRef = useRef<TextInputHandle>(null);

  const duplicateNames = Object.values(workoutData.exercises).map((ex) =>
    ex.name.toLowerCase()
  );
  const EditNameForm = z.object({
    name: z
      .string()
      .trim()
      .min(1)
      .refine((n) => !duplicateNames.includes(n.toLowerCase())),
  });

  const handleSubmit = () => {
    const result = EditNameForm.safeParse({ name });
    if (!result.success) {
      result.error.issues.forEach((err) => {
        if (err.path[0] === "name") {
          inputRef.current?.flashError();
        }
      });
      return;
    }
    const nameTrimmed = result.data.name;
    const oldId = exercise.id;

    setWorkoutData((prev) => {
      const oldExercise = prev.exercises[oldId];
      const updatedExercise = { ...oldExercise, name: nameTrimmed };
      const updatedExercises = { ...prev.exercises, [oldId]: updatedExercise };
      const updatedLiftLogs = prev.liftLogs.map((log) =>
        log.exercise.id === oldId ? { ...log, exercise: updatedExercise } : log
      );
      return {
        ...prev,
        exercises: updatedExercises,
        liftLogs: updatedLiftLogs,
      };
    });

    Toast.show({
      text: `${exercise.name} → ${nameTrimmed}`,
      variant: "success",
    });
    setModalVisible(false);
  };

  return (
    <>
      <ScreenHeaderButton
        Icon={PencilIcon}
        accessibilityLabel={t("exerciseList.rename")}
        onPress={() => {
          setName(exercise.name);
          setModalVisible(true);
        }}
      />

      <FullScreenModal
        modalVisible={modalVisible}
        setModalVisible={setModalVisible}
      >
        <View style={styles.modalContainer}>
          <View style={{ marginBottom: 24, gap: 4 }}>
            <Title>{t("exerciseList.renameTitle")}</Title>
            <Description>{exercise.name}</Description>
          </View>

          <TextInput
            ref={inputRef}
            placeholder={t("exerciseList.name")}
            value={name}
            onChangeText={setName}
            onSubmitEditing={handleSubmit}
          />
          <Button
            containerStyle={styles.confirmButtonContainer}
            onPress={handleSubmit}
          >
            {t("common.confirm")}
          </Button>
        </View>
      </FullScreenModal>
    </>
  );
}

const styles = StyleSheet.create({
  modalContainer: {
    flex: 1,
    position: "relative",
  },
  confirmButtonContainer: {
    marginTop: 20,
  },
});
