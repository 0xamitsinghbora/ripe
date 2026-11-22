import React from "react";
import { StyleSheet, View, TouchableOpacity } from "react-native";
import { PlayIcon, TimerIcon, ChevronUpIcon } from "lucide-react-native";
import Text from "@/components/ui/Text";
import getColor from "@/lib/ui/getColor";
import { useWorkoutSession } from "@/context/WorkoutSessionContext";

export default function ActiveWorkoutMiniBar() {
  const { activeSession, resumeWorkout, isWorkoutModalVisible } = useWorkoutSession();

  // If no workout in progress or modal is already visible full screen, hide mini bar
  if (!activeSession || isWorkoutModalVisible) {
    return null;
  }

  const mins = Math.floor(activeSession.durationSeconds / 60);
  const secs = activeSession.durationSeconds % 60;
  const timeFormatted = `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;

  return (
    <View style={styles.wrapper}>
      <TouchableOpacity style={styles.bar} activeOpacity={0.9} onPress={resumeWorkout}>
        <View style={styles.left}>
          <View style={styles.pulseDot} />
          <View>
            <Text size="14" weight="700" numberOfLines={1}>
              {activeSession.title}
            </Text>
            <View style={styles.timeRow}>
              <TimerIcon size={12} color={getColor("success")} />
              <Text size="12" weight="600" color={getColor("success")}>
                {timeFormatted} • {activeSession.exercises.length} exercises
              </Text>
            </View>
          </View>
        </View>

        <View style={styles.resumeBtn}>
          <Text size="14" weight="700" color={getColor("onColor")}>
            Resume
          </Text>
          <ChevronUpIcon size={16} color={getColor("onColor")} />
        </View>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    position: "absolute",
    bottom: 60, // Above bottom tab bar
    left: 12,
    right: 12,
    zIndex: 999,
  },
  bar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: getColor("base"),
    borderWidth: 1.5,
    borderColor: getColor("success"),
    borderRadius: 14,
    paddingHorizontal: 14,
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
    gap: 10,
    flex: 1,
  },
  pulseDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: getColor("success"),
  },
  timeRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginTop: 2,
  },
  resumeBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: getColor("success"),
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
});
