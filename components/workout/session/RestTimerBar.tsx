import React from "react";
import { StyleSheet, View, TouchableOpacity } from "react-native";
import { TimerIcon, XIcon, PlusIcon, MinusIcon } from "lucide-react-native";
import Text from "@/components/ui/Text";
import getColor from "@/lib/ui/getColor";
import { useWorkoutSession } from "@/context/WorkoutSessionContext";

export default function RestTimerBar() {
  const { restTimer, adjustRestTimer, skipRestTimer } = useWorkoutSession();

  if (!restTimer.active || restTimer.remainingSeconds <= 0) {
    return null;
  }

  const mins = Math.floor(restTimer.remainingSeconds / 60);
  const secs = restTimer.remainingSeconds % 60;
  const formatted = `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;

  return (
    <View style={styles.container}>
      <View style={styles.bar}>
        <View style={styles.left}>
          <TimerIcon size={18} color={getColor("success")} />
          <View>
            <Text size="12" color={getColor("mutedForeground")}>
              Rest Timer {restTimer.exerciseName ? `• ${restTimer.exerciseName}` : ""}
            </Text>
            <Text size="18" weight="700" color={getColor("success")}>
              {formatted}
            </Text>
          </View>
        </View>

        <View style={styles.actions}>
          <TouchableOpacity
            style={styles.adjustBtn}
            onPress={() => adjustRestTimer(-15)}
            accessibilityLabel="Subtract 15 seconds"
          >
            <Text size="12" weight="600" color={getColor("foreground")}>
              -15s
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.adjustBtn}
            onPress={() => adjustRestTimer(30)}
            accessibilityLabel="Add 30 seconds"
          >
            <Text size="12" weight="600" color={getColor("foreground")}>
              +30s
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.skipBtn}
            onPress={skipRestTimer}
            accessibilityLabel="Skip rest timer"
          >
            <XIcon size={16} color={getColor("danger")} />
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: "absolute",
    bottom: 16,
    left: 16,
    right: 16,
    zIndex: 9999,
  },
  bar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: getColor("base"),
    borderWidth: 1.5,
    borderColor: getColor("success"),
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 10,
    shadowColor: getColor("black"),
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 8,
  },
  left: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  actions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  adjustBtn: {
    backgroundColor: getColor("secondary"),
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  skipBtn: {
    backgroundColor: getColor("danger", 0.15),
    padding: 6,
    borderRadius: 8,
  },
});
