import React from "react";
import { StyleSheet, View, TouchableOpacity, Alert } from "react-native";
import { PlayIcon, Trash2Icon } from "lucide-react-native";
import Text from "@/components/ui/Text";
import Title from "@/components/ui/Title";
import Card from "@/components/ui/Card";
import getColor from "@/lib/ui/getColor";
import type { WorkoutRoutine } from "@/lib/workout/sessionTypes";

type Props = {
  routine: WorkoutRoutine;
  onStart: (routine: WorkoutRoutine) => void;
  onDelete?: (id: string) => void;
};

export default function RoutineCard({ routine, onStart, onDelete }: Props) {
  const accentColor = routine.color || getColor("accent");
  const previewExercises = routine.exercises.slice(0, 4);
  const remainingCount = routine.exercises.length - previewExercises.length;

  const handleDelete = () => {
    Alert.alert(
      "Delete Routine",
      `Are you sure you want to delete "${routine.title}"?`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: () => onDelete?.(routine.id),
        },
      ]
    );
  };

  return (
    <Card style={styles.card}>
      <View style={[styles.colorBar, { backgroundColor: accentColor }]} />

      <View style={styles.content}>
        <View style={styles.topRow}>
          <View style={styles.titleInfo}>
            <Title size="18">{routine.title}</Title>
            {routine.description ? (
              <Text size="12" color={getColor("mutedForeground")} numberOfLines={1}>
                {routine.description}
              </Text>
            ) : null}
          </View>

          <View style={styles.topActions}>
            {onDelete && (
              <TouchableOpacity style={styles.deleteBtn} onPress={handleDelete}>
                <Trash2Icon size={16} color={getColor("mutedForeground")} />
              </TouchableOpacity>
            )}

            <TouchableOpacity
              style={[styles.startBtn, { backgroundColor: accentColor }]}
              onPress={() => onStart(routine)}
            >
              <PlayIcon size={14} color={getColor("onColor")} fill={getColor("onColor")} />
              <Text size="14" weight="700" color={getColor("onColor")}>
                Start
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Exercises Preview */}
        <View style={styles.exercisesList}>
          {previewExercises.map((ex, idx) => (
            <View key={`ex-item-${idx}`} style={styles.exerciseRow}>
              <Text size="14" weight="500">
                {ex.targetSets} × {ex.exerciseName}
              </Text>
              <Text size="12" color={getColor("mutedForeground")}>
                {ex.targetReps}
              </Text>
            </View>
          ))}
          {remainingCount > 0 && (
            <Text size="12" color={getColor("mutedForeground")} style={styles.moreText}>
              +{remainingCount} more exercises
            </Text>
          )}
        </View>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: 0,
    marginBottom: 12,
    borderRadius: 16,
    overflow: "hidden",
    flexDirection: "row",
    backgroundColor: getColor("base"),
    borderWidth: 1,
    borderColor: getColor("secondary"),
  },
  colorBar: {
    width: 6,
  },
  content: {
    flex: 1,
    padding: 16,
  },
  topRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  titleInfo: {
    flex: 1,
    marginRight: 12,
  },
  topActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  deleteBtn: {
    padding: 6,
  },
  startBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
  },
  exercisesList: {
    borderTopWidth: 1,
    borderColor: getColor("secondary"),
    paddingTop: 10,
    gap: 4,
  },
  exerciseRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  moreText: {
    marginTop: 4,
  },
});
