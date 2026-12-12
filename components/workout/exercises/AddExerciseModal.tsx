import { useWorkoutContext } from "@/context/WorkoutContext";
import React, { useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { z } from "zod";
import Button from "../ui/Button";
import TextInput, { TextInputHandle } from "../ui/TextInput";
import Title from "../ui/Title";
import { Toast } from "@/components/ui/Toast";
import uuidv4 from "@/lib/utils/uuidv4";
import { useTranslation } from "@/lib/i18n";

type Props = {
  onClose: () => void;
}

export default function AddExerciseModal({ onClose }: Props) {
  const { t } = useTranslation();
  const { workoutData, setWorkoutData } = useWorkoutContext();
  const [name, setName] = useState("");
  const inputRef = useRef<TextInputHandle>(null);

  const duplicateNames = Object.values(workoutData.exercises).map((ex) =>
    ex.name.toLowerCase()
  );
  const AddExerciseForm = z.object({
    name: z
      .string()
      .trim()
      .min(1)
      .refine((n) => !duplicateNames.includes(n.toLowerCase())),
  });

  const handleAdd = () => {
    const result = AddExerciseForm.safeParse({ name });
    if (!result.success) {
      result.error.issues.forEach((err) => {
        if (err.path[0] === "name") {
          inputRef.current?.flashError();
        }
      });
      return;
    }
    const nameTrimmed = result.data.name;

    const id = uuidv4();
    setWorkoutData((prev) => ({
      ...prev,
      exercises: {
        ...prev.exercises,
        [id]: { id, name: nameTrimmed, isFavorite: false },
      },
    }));

    Toast.show({ text: `${nameTrimmed} added`, variant: "success" });
    onClose();
  };

  return (
    <View style={styles.container}>
      <Title style={styles.title}>{t("session.addExercise")}</Title>

      <TextInput
        ref={inputRef}
        placeholder={t("exerciseList.name")}
        value={name}
        onChangeText={setName}
        onSubmitEditing={handleAdd}
      />
      <Button
        containerStyle={styles.confirmButtonContainer}
        onPress={handleAdd}
      >
        {t("exerciseList.add")}
      </Button>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    position: "relative",
  },
  title: {
    marginBottom: 26,
  },
  confirmButtonContainer: {
    marginTop: 20,
  },
});
