import { useWorkoutContext } from "@/context/WorkoutContext";
import { Exercise } from "@/zod/schemas/workout/ExerciseSchema";
import { useRouter } from "expo-router";
import { StarIcon, TrashIcon } from "lucide-react-native";
import React, { useState } from "react";
import { StyleSheet, View } from "react-native";
import AlertDialog from "../ui/AlertDialog";
import Text from "../ui/Text";
import { Toast } from "@/components/ui/Toast";
import Button from "../ui/Button";
import useLegacyColor from "@/lib/ui/useLegacyColor";
import { useTranslation } from "@/lib/i18n";
import { typeScale } from "@/lib/ui/tokens";

type Props = {
  item: Exercise;
  logsCount: number;
}

export default function ExerciseListItem({ item, logsCount }: Props) {
  const { t } = useTranslation();
  const getColor = useLegacyColor();
  const router = useRouter();
  const { setWorkoutData } = useWorkoutContext();
  const [dialogVisible, setDialogVisible] = useState(false);

  const toggleFavorite = () => {
    setWorkoutData((prev) => {
      const exercise = prev.exercises[item.id];
      const updatedExercise = { ...exercise, isFavorite: !exercise.isFavorite };
      return {
        ...prev,
        exercises: { ...prev.exercises, [item.id]: updatedExercise },
      };
    });
  };

  const handleDelete = () => {
    setDialogVisible(false);
    setWorkoutData((prev) => {
      const { [item.id]: removed, ...restExercises } = prev.exercises;
      return {
        ...prev,
        exercises: restExercises,
        liftLogs: prev.liftLogs.filter((log) => log.exercise.id !== item.id),
      };
    });

    Toast.show({ text: t("exerciseList.deleted", { name: item.name }), variant: "success" });
  };

  return (
    <>
      <View style={styles.container}>
        <Button
          variant="ghost"
          containerStyle={styles.mainPressableContainer}
          pressableStyle={styles.mainPressable}
          onPress={() => { router.navigate(`/app/(workout)/exercise/${item.id}`); }}
          text={false}
        >
          <Text style={styles.mainText}>{item.name}</Text>

          <View style={styles.iconsContainer}>
            <Button accessibilityLabel={t(item.isFavorite ? "exerciseList.unfavorite" : "exerciseList.favorite")}
              variant="ghost"
              pressableStyle={styles.favoritePressable}
              containerStyle={styles.favoriteContainer}
              android_ripple={{ color: getColor("fill"), radius: 20 }}
              onPress={toggleFavorite}
            >
              <StarIcon
                size={20}
                strokeWidth={1.75}
                color={
                  item.isFavorite
                    ? getColor("accent")
                    : getColor("textSecondary")
                }
                fill={item.isFavorite ? getColor("accent") : "transparent"}
              />
            </Button>
            <Button accessibilityLabel={t("exerciseList.deleteName", { name: item.name })}
              variant="ghost"
              pressableStyle={styles.deletePressable}
              android_ripple={{ color: getColor("fill"), radius: 20 }}
              onPress={() => { setDialogVisible(true); }}
            >
              <TrashIcon
                size={20}
                strokeWidth={1.75}
                color={getColor("textSecondary")}
              />
            </Button>
          </View>
        </Button>
      </View>

      <AlertDialog
        visible={dialogVisible}
        buttonVariant="destructive"
        title={t("exerciseList.deleteTitle")}
        content={
          logsCount > 0
            ? t("exerciseList.deleteWithLogs", { count: logsCount })
            : t("exerciseList.deleteMsg")
        }
        confirmText={t("common.delete")}
        onCancel={() => { setDialogVisible(false); }}
        onConfirm={handleDelete}
      />
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: 16,
  },
  mainPressableContainer: {
    position: "relative",
  },
  mainPressable: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: 0,
  },
  mainText: {
    fontSize: typeScale.body.fontSize,
    padding: 14,
    flex: 1,
    flexShrink: 1,
  },
  iconsContainer: {
    height: "100%",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-end",
  },
  favoritePressable: {
    height: "100%",
    width: 40,
    padding: 0,
    alignItems: "center",
    justifyContent: "center",
    marginRight: -5,
  },
  favoriteContainer: {
    overflow: "visible",
  },
  deletePressable: {
    height: "100%",
    width: 40,
    padding: 0,
    alignItems: "center",
    justifyContent: "center",
  },
});
