import React from "react";
import { StyleSheet, View, TouchableOpacity } from "react-native";
import {
  TimerIcon,
  DumbbellIcon,
  TrophyIcon,
  RotateCcwIcon,
  CheckCircle2Icon,
} from "lucide-react-native";
import Text from "@/components/ui/Text";
import Title from "@/components/ui/Title";
import Card from "@/components/ui/Card";
import getColor from "@/lib/ui/getColor";
import { useProfile } from "@/lib/db/hooks";
import { getUserLocaleInfo } from "@/lib/units/localization";
import type { WorkoutSession } from "@/lib/workout/sessionTypes";

type Props = {
  session: WorkoutSession;
  onRepeat: (session: WorkoutSession) => void;
};

export default function WorkoutHistoryCard({ session, onRepeat }: Props) {
  const profile = useProfile();
  const isImperial =
    (profile.data?.measurementSystem ?? getUserLocaleInfo().measurementSystem) ===
    "imperial";
  const unit = isImperial ? "lbs" : "kg";

  const dateObj = new Date(session.startTime);
  const formattedDate = dateObj.toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
  const formattedTime = dateObj.toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
  });

  const mins = Math.floor(session.durationSeconds / 60);
  const durationText = mins > 0 ? `${mins}m` : `${session.durationSeconds}s`;

  const volumeDisplay = isImperial
    ? Math.round(session.volumeKg * 2.20462).toLocaleString()
    : Math.round(session.volumeKg).toLocaleString();

  return (
    <Card style={styles.card}>
      {/* Top Header */}
      <View style={styles.header}>
        <View>
          <Text size="12" color={getColor("mutedForeground")}>
            {formattedDate} • {formattedTime}
          </Text>
          <Title size="18">{session.title}</Title>
        </View>

        <TouchableOpacity style={styles.repeatBtn} onPress={() => onRepeat(session)}>
          <RotateCcwIcon size={14} color={getColor("primary")} />
          <Text size="12" weight="600" color={getColor("primary")}>
            Repeat
          </Text>
        </TouchableOpacity>
      </View>

      {/* Stats Row */}
      <View style={styles.statsRow}>
        <View style={styles.statChip}>
          <TimerIcon size={14} color={getColor("accent")} />
          <Text size="14" weight="600">
            {durationText}
          </Text>
        </View>

        <View style={styles.statChip}>
          <DumbbellIcon size={14} color={getColor("success")} />
          <Text size="14" weight="600">
            {volumeDisplay} {unit}
          </Text>
        </View>

        <View style={styles.statChip}>
          <CheckCircle2Icon size={14} color={getColor("info")} />
          <Text size="14" weight="600">
            {session.totalSets} sets
          </Text>
        </View>

        {session.prs && session.prs.length > 0 && (
          <View style={styles.prBadge}>
            <TrophyIcon size={13} color={getColor("warning")} />
            <Text size="12" weight="700" color={getColor("warning")}>
              {session.prs.length} PR{session.prs.length > 1 ? "s" : ""}
            </Text>
          </View>
        )}
      </View>

      {/* Exercises Summary Chips */}
      <View style={styles.exercisesList}>
        {session.exercises.map((ex, idx) => {
          const completedSets = ex.sets.filter((s) => s.completed);
          const bestSet = [...completedSets].sort((a, b) => b.weight - a.weight)[0];
          const bestSetWeight = bestSet
            ? isImperial
              ? Math.round(bestSet.weight * 2.20462)
              : Math.round(bestSet.weight)
            : 0;

          return (
            <View key={`hist-ex-${idx}`} style={styles.exRow}>
              <Text size="14" weight="500" style={styles.exName}>
                {completedSets.length} × {ex.exerciseName}
              </Text>
              {bestSet && bestSet.weight > 0 ? (
                <Text size="12" color={getColor("mutedForeground")}>
                  Best: {bestSetWeight}{unit} × {bestSet.reps}
                </Text>
              ) : null}
            </View>
          );
        })}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: 16,
    marginBottom: 12,
    borderRadius: 16,
    backgroundColor: getColor("base"),
    borderWidth: 1,
    borderColor: getColor("secondary"),
  },
  header: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    marginBottom: 10,
  },
  repeatBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: getColor("accent", 0.1),
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  statsRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 8,
    marginBottom: 12,
  },
  statChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: getColor("secondary"),
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  prBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: getColor("warning", 0.15),
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  exercisesList: {
    borderTopWidth: 1,
    borderColor: getColor("secondary"),
    paddingTop: 10,
    gap: 4,
  },
  exRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  exName: {
    flex: 1,
    marginRight: 8,
  },
});
