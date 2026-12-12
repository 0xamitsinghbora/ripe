import { useWorkoutContext } from "@/context/WorkoutContext";
import { Exercise } from "@/zod/schemas/workout/ExerciseSchema";
import React, { useRef, useState, useMemo } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { DumbbellIcon } from "lucide-react-native";
import { z } from "zod";
import Button from "../ui/Button";
import ComboBox from "../ui/ComboBox";
import Description from "../ui/Description";
import TextInput, { TextInputHandle } from "../ui/TextInput";
import Title from "../ui/Title";
import PlateCalculatorModal from "../equipment/PlateCalculatorModal";
import getColor from "@/lib/ui/getColor";
import { useProfile } from "@/lib/db/hooks";
import { getUserLocaleInfo } from "@/lib/units/localization";
import useThemedStyles from "@/lib/ui/useThemedStyles";
import useLegacyColor from "@/lib/ui/useLegacyColor";
import { useTranslation } from "@/lib/i18n";
import { radius, typeScale } from "@/lib/ui/tokens";

type LogLiftProps = {
  onInputFocus?: () => void;
  onInputBlur?: () => void;
  editingEnabled?: boolean;
  startingValues?: {
    exercise?: string;
    weight?: string;
    reps?: string;
  };
  handleLog: ({
    exercise,
    weight,
    reps,
  }: {
    exercise: Exercise;
    weight: number;
    reps: number;
  }) => void;
  onClose: () => void;
  title?: string;
  description?: string;
}

export default function LogLift({
  onInputFocus,
  onInputBlur,
  editingEnabled = true,
  startingValues,
  handleLog,
  onClose,
  title,
  description,
}: LogLiftProps) {
  const { t } = useTranslation();
  const getColor = useLegacyColor();
  const styles = useThemedStyles(makeStyles);
  const { workoutData } = useWorkoutContext();
  const profile = useProfile();
  const isImperial =
    (profile.data?.measurementSystem ?? getUserLocaleInfo().measurementSystem) ===
    "imperial";
  const unit = isImperial ? "lbs" : "kg";

  const [exercise, setExercise] = useState(startingValues?.exercise ?? "");
  const [weight, setWeight] = useState(startingValues?.weight ?? "");
  const [reps, setReps] = useState(startingValues?.reps ?? "");
  const [plateModalVisible, setPlateModalVisible] = useState(false);

  const exerciseInputRef = useRef<TextInputHandle>(null);
  const weightInputRef = useRef<TextInputHandle>(null);
  const repsInputRef = useRef<TextInputHandle>(null);

  const exerciseList = Object.values(workoutData.exercises).map((e) => e.name);
  const favoriteExercises = Object.values(workoutData.exercises)
    .filter((e) => e.isFavorite)
    .map((e) => e.name);

  const lastLog = useMemo(() => {
    if (!exercise) return undefined;
    const logs = workoutData.liftLogs
      .filter((log) => log.exercise.name === exercise)
      .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
    return logs.length > 0 ? logs[logs.length - 1] : undefined;
  }, [workoutData.liftLogs, exercise]);

  const LogLiftForm = z.object({
    exercise: z
      .string()
      .trim()
      .min(1)
      .refine((name) => exerciseList.includes(name)),
    weight: z.preprocess(
      (v) => parseFloat(v as string),
      z.number().nonnegative()
    ),
    reps: z.preprocess((v) => parseFloat(v as string), z.number().int().min(1)),
  });

  const handleSubmit = () => {
    const result = LogLiftForm.safeParse({ exercise, weight, reps });
    if (!result.success) {
      result.error.issues.forEach((err) => {
        const field = err.path[0];
        if (field === "exercise") {
          exerciseInputRef.current?.flashError();
        } else if (field === "weight") {
          weightInputRef.current?.flashError();
        } else if (field === "reps") {
          repsInputRef.current?.flashError();
        }
      });
      return;
    }

    const { exercise: exName, weight: wt, reps: rp } = result.data;
    const exerciseEntry = Object.values(workoutData.exercises).find(
      (e) => e.name === exName
    );

    // The schema already checks the name is in `exerciseList`, so this is
    // defensive only.
    if (!exerciseEntry) {
      exerciseInputRef.current?.flashError();
      return;
    }

    handleLog({ exercise: exerciseEntry, weight: wt, reps: rp });
    onClose();
  };

  return (
    <>
      <View style={{ marginBottom: 24, gap: 4 }}>
        <Title>{title ?? t("logLift.title")}</Title>
        {description && <Description>{description}</Description>}
      </View>
      <View style={styles.inputsContainer}>
        <ComboBox
          options={exerciseList}
          favorites={favoriteExercises}
          value={exercise}
          onChange={setExercise}
          clearable={editingEnabled}
          placeholder={t("logLift.exercise")}
          editable={editingEnabled}
          inputRef={exerciseInputRef}
          inputProps={{
            returnKeyType: "next",
            onSubmitEditing: () => weightInputRef.current?.focus(),
            submitBehavior: "submit",
          }}
          onInputFocus={onInputFocus}
          onInputBlur={onInputBlur}
        />
        <View style={styles.weightRow}>
          <View style={styles.weightInputWrapper}>
            <TextInput
              placeholder={
                lastLog
                  ? t("logLift.weight", { value: `${lastLog.weight} ${unit}` })
                  : t("logLift.weight", { value: unit })
              }
              keyboardType="numeric"
              submitBehavior="submit"
              returnKeyType="next"
              onSubmitEditing={() => {
                if (lastLog && !weight) {
                  setWeight(String(lastLog.weight));
                }
                repsInputRef.current?.focus();
              }}
              ref={weightInputRef}
              value={weight}
              onChangeText={setWeight}
              editable={editingEnabled}
              onFocus={onInputFocus}
              onBlur={onInputBlur}
            />
          </View>
          <Pressable
            onPress={() => { setPlateModalVisible(true); }}
            style={styles.plateButton}
            accessibilityLabel={t("plate.title")}
          >
            <DumbbellIcon size={20} color={getColor("accent")} />
          </Pressable>
        </View>
        <TextInput
          placeholder={
            lastLog ? t("logLift.repsWith", { value: lastLog.reps }) : t("logLift.reps")
          }
          keyboardType="numeric"
          submitBehavior={lastLog && !reps ? "submit" : "blurAndSubmit"}
          returnKeyType={lastLog && !reps ? "next" : "done"}
          ref={repsInputRef}
          value={reps}
          onChangeText={setReps}
          editable={editingEnabled}
          onFocus={onInputFocus}
          onBlur={onInputBlur}
          onSubmitEditing={() => {
            if (lastLog && !reps) {
              setReps(String(lastLog.reps));
            } else {
              handleSubmit();
            }
          }}
        />
      </View>
      <Button
        containerStyle={styles.confirmButtonContainer}
        onPress={handleSubmit}
      >
        {t("logLift.log")}
      </Button>

      <PlateCalculatorModal
        visible={plateModalVisible}
        onClose={() => { setPlateModalVisible(false); }}
        initialWeight={
          weight ? parseFloat(weight) : lastLog ? lastLog.weight : undefined
        }
        unit={unit}
        onApplyWeight={(appliedWeight) => {
          setWeight(String(appliedWeight));
          repsInputRef.current?.focus();
        }}
      />
    </>
  );
}

const makeStyles = () =>
  StyleSheet.create({
  inputsContainer: {
    gap: 16,
  },
  weightRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  weightInputWrapper: {
    flex: 1,
  },
  plateButton: {
    width: 48,
    height: 48,
    borderRadius: radius.md,
    backgroundColor: getColor("fill"),
    alignItems: "center",
    justifyContent: "center",
  },
  confirmButtonContainer: {
    marginTop: 20,
  },
  dropdown: {
    position: "absolute",
    top: 40,
    left: 0,
    right: 0,
    backgroundColor: getColor("surfaceRaised"),
    elevation: 1,
    zIndex: 1000,
  },
  dropdownItem: {
    padding: 10,
    fontSize: typeScale.body.fontSize,
  },
});
