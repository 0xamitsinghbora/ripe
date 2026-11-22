import React, { useState } from "react";
import {
  StyleSheet,
  View,
  TouchableOpacity,
  TextInput as RNTextInput,
  Modal,
  Alert,
} from "react-native";
import {
  CheckIcon,
  PlusIcon,
  Trash2Icon,
  MoreVerticalIcon,
  TimerIcon,
  DiscIcon,
  SparklesIcon,
} from "lucide-react-native";
import Text from "@/components/ui/Text";
import Title from "@/components/ui/Title";
import Card from "@/components/ui/Card";
import getColor from "@/lib/ui/getColor";
import { useProfile } from "@/lib/db/hooks";
import { getUserLocaleInfo } from "@/lib/units/localization";
import { useWorkoutSession } from "@/context/WorkoutSessionContext";
import PlateCalculatorModal from "../equipment/PlateCalculatorModal";
import type {
  WorkoutSessionExercise,
  WorkoutSet,
  WorkoutSetType,
} from "@/lib/workout/sessionTypes";
import { SET_TYPE_LABELS } from "@/lib/workout/sessionTypes";

type Props = {
  exercise: WorkoutSessionExercise;
  index: number;
};

export default function ExerciseCard({ exercise, index }: Props) {
  const {
    addSet,
    removeSet,
    toggleSetCompleted,
    updateSet,
    updateSetType,
    removeExercise,
    startRestTimer,
  } = useWorkoutSession();

  const profile = useProfile();
  const isImperial =
    (profile.data?.measurementSystem ?? getUserLocaleInfo().measurementSystem) ===
    "imperial";
  const weightUnit = isImperial ? "lbs" : "kg";

  // Menu states
  const [menuVisible, setMenuVisible] = useState(false);
  const [plateCalcVisible, setPlateCalcVisible] = useState(false);
  const [setTypeTargetSetId, setSetTypeTargetSetId] = useState<string | null>(null);

  // Helper conversion: Internal KG <-> Display unit
  const kgToDisplay = (kg: number): string => {
    if (kg <= 0) return "";
    if (isImperial) {
      return String(Math.round(kg * 2.20462 * 10) / 10);
    }
    return String(Math.round(kg * 10) / 10);
  };

  const displayToKg = (text: string): number => {
    const val = parseFloat(text);
    if (isNaN(val) || val <= 0) return 0;
    if (isImperial) {
      return Math.round((val / 2.20462) * 10) / 10;
    }
    return Math.round(val * 10) / 10;
  };

  const isBarbell =
    exercise.equipment.toLowerCase().includes("barbell") ||
    exercise.exerciseName.toLowerCase().includes("barbell") ||
    exercise.exerciseName.toLowerCase().includes("bench press") ||
    exercise.exerciseName.toLowerCase().includes("squat") ||
    exercise.exerciseName.toLowerCase().includes("deadlift");

  return (
    <Card style={styles.card}>
      {/* Exercise Header */}
      <View style={styles.header}>
        <View style={styles.titleInfo}>
          <View style={styles.indexBadge}>
            <Text size="12" weight="700" color={getColor("accent")}>
              {index + 1}
            </Text>
          </View>
          <View>
            <Title size="16">{exercise.exerciseName}</Title>
            <View style={styles.metaRow}>
              <Text size="12" color={getColor("mutedForeground")}>
                {exercise.muscleGroup} • {exercise.equipment}
              </Text>
              <TouchableOpacity
                style={styles.restBadge}
                onPress={() => startRestTimer(exercise.restTimerSeconds || 90, exercise.exerciseName)}
              >
                <TimerIcon size={12} color={getColor("success")} />
                <Text size="12" weight="600" color={getColor("success")}>
                  {exercise.restTimerSeconds || 90}s rest
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>

        <TouchableOpacity style={styles.moreBtn} onPress={() => setMenuVisible(true)}>
          <MoreVerticalIcon size={18} color={getColor("mutedForeground")} />
        </TouchableOpacity>
      </View>

      {/* Hevy Sets Table Header */}
      <View style={styles.tableHeader}>
        <Text size="10" weight="700" color={getColor("mutedForeground")} style={styles.colSet}>
          SET
        </Text>
        <Text size="10" weight="700" color={getColor("mutedForeground")} style={styles.colPrevious}>
          PREVIOUS
        </Text>
        <Text size="10" weight="700" color={getColor("mutedForeground")} style={styles.colInput}>
          {weightUnit.toUpperCase()}
        </Text>
        <Text size="10" weight="700" color={getColor("mutedForeground")} style={styles.colInput}>
          REPS
        </Text>
        <Text size="10" weight="700" color={getColor("mutedForeground")} style={styles.colCheck}>
          ✓
        </Text>
      </View>

      {/* Set Rows */}
      {exercise.sets.map((set, sIdx) => {
        const isWarmup = set.type === "warmup";
        const isDrop = set.type === "dropset";
        const isFail = set.type === "failure";

        const setBadgeText =
          isWarmup ? "W" : isDrop ? "D" : isFail ? "F" : String(set.setNumber);

        const badgeColor =
          isWarmup ? getColor("warning") : isDrop ? getColor("info") : isFail ? getColor("danger") : getColor("mutedForeground");

        const previousText = set.previous
          ? `${kgToDisplay(set.previous.weight)}${weightUnit} x ${set.previous.reps}`
          : "—";

        return (
          <View
            key={set.id}
            style={[
              styles.setRow,
              set.completed && styles.setRowCompleted,
              sIdx % 2 === 1 && !set.completed && styles.setRowAlt,
            ]}
          >
            {/* Set Type / Number Button */}
            <TouchableOpacity
              style={[styles.badgeBtn, (isWarmup || isDrop || isFail) && { backgroundColor: `${badgeColor}25` }]}
              onPress={() => setSetTypeTargetSetId(set.id)}
            >
              <Text size="12" weight="700" color={badgeColor}>
                {setBadgeText}
              </Text>
            </TouchableOpacity>

            {/* Previous */}
            <View style={styles.colPrevious}>
              <Text size="12" color={getColor("mutedForeground")} numberOfLines={1}>
                {previousText}
              </Text>
            </View>

            {/* Weight Input */}
            <View style={styles.colInput}>
              <RNTextInput
                style={[styles.input, set.completed && styles.inputCompleted]}
                keyboardType="decimal-pad"
                placeholder={set.previous ? kgToDisplay(set.previous.weight) : "0"}
                placeholderTextColor={getColor("mutedForeground")}
                defaultValue={set.weight > 0 ? kgToDisplay(set.weight) : ""}
                onChangeText={(val) => updateSet(exercise.instanceId, set.id, { weight: displayToKg(val) })}
              />
            </View>

            {/* Reps Input */}
            <View style={styles.colInput}>
              <RNTextInput
                style={[styles.input, set.completed && styles.inputCompleted]}
                keyboardType="number-pad"
                placeholder={set.previous ? String(set.previous.reps) : "10"}
                placeholderTextColor={getColor("mutedForeground")}
                defaultValue={set.reps > 0 ? String(set.reps) : ""}
                onChangeText={(val) =>
                  updateSet(exercise.instanceId, set.id, { reps: parseInt(val, 10) || 0 })
                }
              />
            </View>

            {/* Checkmark Completion Button */}
            <TouchableOpacity
              style={[styles.checkBtn, set.completed && styles.checkBtnCompleted]}
              onPress={() => toggleSetCompleted(exercise.instanceId, set.id)}
            >
              <CheckIcon size={16} color={set.completed ? getColor("onColor") : getColor("mutedForeground")} />
            </TouchableOpacity>

            {/* Delete Set */}
            <TouchableOpacity
              style={styles.deleteSetBtn}
              onPress={() => removeSet(exercise.instanceId, set.id)}
            >
              <Trash2Icon size={14} color={getColor("mutedForeground")} />
            </TouchableOpacity>
          </View>
        );
      })}

      {/* Add Set Button */}
      <TouchableOpacity style={styles.addSetBtn} onPress={() => addSet(exercise.instanceId)}>
        <PlusIcon size={16} color={getColor("primary")} />
        <Text size="14" weight="600" color={getColor("primary")}>
          Add Set
        </Text>
      </TouchableOpacity>

      {/* Exercise Options Modal */}
      <Modal visible={menuVisible} transparent animationType="fade" onRequestClose={() => setMenuVisible(false)}>
        <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={() => setMenuVisible(false)}>
          <View style={styles.menuSheet}>
            <Title size="16" style={styles.menuTitle}>
              {exercise.exerciseName}
            </Title>

            {isBarbell && (
              <TouchableOpacity
                style={styles.menuOption}
                onPress={() => {
                  setMenuVisible(false);
                  setPlateCalcVisible(true);
                }}
              >
                <DiscIcon size={18} color={getColor("accent")} />
                <Text size="16" weight="600">
                  Barbell Plate Calculator
                </Text>
              </TouchableOpacity>
            )}

            <TouchableOpacity
              style={styles.menuOption}
              onPress={() => {
                setMenuVisible(false);
                startRestTimer(exercise.restTimerSeconds || 90, exercise.exerciseName);
              }}
            >
              <TimerIcon size={18} color={getColor("success")} />
              <Text size="16" weight="600">
                Start Rest Timer ({exercise.restTimerSeconds || 90}s)
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.menuOption, { borderTopWidth: 1, borderColor: getColor("secondary") }]}
              onPress={() => {
                setMenuVisible(false);
                removeExercise(exercise.instanceId);
              }}
            >
              <Trash2Icon size={18} color={getColor("danger")} />
              <Text size="16" weight="600" color={getColor("danger")}>
                Remove Exercise
              </Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>

      {/* Set Type Selector Modal */}
      <Modal
        visible={setTypeTargetSetId !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setSetTypeTargetSetId(null)}
      >
        <TouchableOpacity
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => setSetTypeTargetSetId(null)}
        >
          <View style={styles.menuSheet}>
            <Title size="16" style={styles.menuTitle}>
              Select Set Type
            </Title>
            {(["normal", "warmup", "dropset", "failure"] as WorkoutSetType[]).map((st) => {
              const meta = SET_TYPE_LABELS[st];
              return (
                <TouchableOpacity
                  key={`st-${st}`}
                  style={styles.menuOption}
                  onPress={() => {
                    if (setTypeTargetSetId) {
                      updateSetType(exercise.instanceId, setTypeTargetSetId, st);
                    }
                    setSetTypeTargetSetId(null);
                  }}
                >
                  <View style={[styles.badgeBtn, { backgroundColor: `${meta.color}25` }]}>
                    <Text size="12" weight="700" color={meta.color}>
                      {meta.badge || "1"}
                    </Text>
                  </View>
                  <Text size="16" weight="600">
                    {meta.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </TouchableOpacity>
      </Modal>

      {/* Plate Calculator Modal Integration */}
      {isBarbell && (
        <PlateCalculatorModal
          visible={plateCalcVisible}
          onClose={() => setPlateCalcVisible(false)}
          initialWeight={exercise.sets[0]?.weight ? Number(kgToDisplay(exercise.sets[0].weight)) : 60}
          unit={isImperial ? "lbs" : "kg"}
          onApplyWeight={(w) => {
            if (exercise.sets.length > 0) {
              updateSet(exercise.instanceId, exercise.sets[0].id, {
                weight: displayToKg(String(w)),
              });
            }
          }}
        />
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: 14,
    marginBottom: 14,
    backgroundColor: getColor("base"),
    borderRadius: 16,
    borderWidth: 1,
    borderColor: getColor("secondary"),
  },
  header: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  titleInfo: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    flex: 1,
  },
  indexBadge: {
    width: 26,
    height: 26,
    borderRadius: 8,
    backgroundColor: getColor("accent", 0.15),
    alignItems: "center",
    justifyContent: "center",
  },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 2,
  },
  restBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: getColor("success", 0.12),
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  moreBtn: {
    padding: 6,
  },
  tableHeader: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderColor: getColor("secondary"),
    marginBottom: 4,
  },
  colSet: {
    width: 38,
    textAlign: "center",
  },
  colPrevious: {
    flex: 1,
    paddingHorizontal: 6,
  },
  colInput: {
    width: 68,
    alignItems: "center",
    marginHorizontal: 3,
  },
  colCheck: {
    width: 38,
    textAlign: "center",
  },
  setRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 6,
    borderRadius: 8,
  },
  setRowAlt: {
    backgroundColor: getColor("white", 0.02),
  },
  setRowCompleted: {
    backgroundColor: getColor("success", 0.08),
  },
  badgeBtn: {
    width: 32,
    height: 28,
    borderRadius: 6,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: getColor("secondary"),
  },
  input: {
    width: 64,
    height: 34,
    borderRadius: 8,
    backgroundColor: getColor("secondary"),
    color: getColor("foreground"),
    textAlign: "center",
    fontSize: 14,
    fontWeight: "600",
  },
  inputCompleted: {
    backgroundColor: getColor("success", 0.15),
    color: getColor("success"),
  },
  checkBtn: {
    width: 34,
    height: 34,
    borderRadius: 8,
    backgroundColor: getColor("secondary"),
    alignItems: "center",
    justifyContent: "center",
  },
  checkBtnCompleted: {
    backgroundColor: getColor("success"),
  },
  deleteSetBtn: {
    padding: 6,
    marginLeft: 2,
  },
  addSetBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 10,
    marginTop: 8,
    borderRadius: 10,
    backgroundColor: getColor("accent", 0.08),
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: getColor("black", 0.6),
    justifyContent: "flex-end",
  },
  menuSheet: {
    backgroundColor: getColor("base"),
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
    paddingBottom: 36,
  },
  menuTitle: {
    marginBottom: 16,
    textAlign: "center",
  },
  menuOption: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 14,
  },
});
