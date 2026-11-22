import React from "react";
import {
  StyleSheet,
  View,
  ScrollView,
  TouchableOpacity,
  Modal,
} from "react-native";
import {
  TrophyIcon,
  FlameIcon,
  TimerIcon,
  DumbbellIcon,
  CheckCircle2Icon,
  SparklesIcon,
} from "lucide-react-native";
import Text from "@/components/ui/Text";
import Title from "@/components/ui/Title";
import Button from "@/components/ui/Button";
import Card from "@/components/ui/Card";
import getColor from "@/lib/ui/getColor";
import { useProfile } from "@/lib/db/hooks";
import { getUserLocaleInfo } from "@/lib/units/localization";
import { useWorkoutSession } from "@/context/WorkoutSessionContext";
import type { WorkoutSession } from "@/lib/workout/sessionTypes";

export default function WorkoutCompletedModal() {
  const { completedCelebration, setCompletedCelebration } = useWorkoutSession();
  const profile = useProfile();
  const isImperial =
    (profile.data?.measurementSystem ?? getUserLocaleInfo().measurementSystem) ===
    "imperial";
  const unit = isImperial ? "lbs" : "kg";

  if (!completedCelebration) return null;

  const session = completedCelebration;

  const mins = Math.floor(session.durationSeconds / 60);
  const secs = session.durationSeconds % 60;
  const durationText = mins > 0 ? `${mins}m ${secs}s` : `${secs}s`;

  const volumeDisplay = isImperial
    ? Math.round(session.volumeKg * 2.20462).toLocaleString()
    : Math.round(session.volumeKg).toLocaleString();

  const handleClose = () => {
    setCompletedCelebration(null);
  };

  return (
    <Modal visible={true} animationType="slide" presentationStyle="fullScreen" onRequestClose={handleClose}>
      <View style={styles.container}>
        <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
          {/* Header Trophy & Confetti */}
          <View style={styles.hero}>
            <View style={styles.trophyCircle}>
              <TrophyIcon size={44} color={getColor("warning")} />
            </View>
            <Title size="24" style={styles.heroTitle}>
              Workout Completed!
            </Title>
            <Text size="14" color={getColor("mutedForeground")}>
              {session.title}
            </Text>
          </View>

          {/* PRs Section */}
          {session.prs && session.prs.length > 0 && (
            <View style={styles.prsSection}>
              <View style={styles.sectionHeaderRow}>
                <SparklesIcon size={18} color={getColor("warning")} />
                <Title size="16">New Personal Records ({session.prs.length})</Title>
              </View>

              {session.prs.map((pr, idx) => (
                <View key={`pr-${idx}`} style={styles.prCard}>
                  <View style={styles.prBadge}>
                    <TrophyIcon size={16} color={getColor("warning")} />
                  </View>
                  <View style={styles.prInfo}>
                    <Text size="14" weight="700">
                      {pr.exerciseName}
                    </Text>
                    <Text size="12" color={getColor("mutedForeground")}>
                      New Best: {pr.value} {pr.previousValue ? `(Previous: ${pr.previousValue})` : ""}
                    </Text>
                  </View>
                </View>
              ))}
            </View>
          )}

          {/* Big Summary Stats Grid */}
          <View style={styles.statsGrid}>
            <Card style={styles.statCard}>
              <TimerIcon size={20} color={getColor("accent")} />
              <Text size="20" weight="700" style={styles.statValue}>
                {durationText}
              </Text>
              <Text size="12" color={getColor("mutedForeground")}>
                Duration
              </Text>
            </Card>

            <Card style={styles.statCard}>
              <DumbbellIcon size={20} color={getColor("success")} />
              <Text size="20" weight="700" style={styles.statValue}>
                {volumeDisplay} {unit}
              </Text>
              <Text size="12" color={getColor("mutedForeground")}>
                Volume
              </Text>
            </Card>

            <Card style={styles.statCard}>
              <CheckCircle2Icon size={20} color={getColor("info")} />
              <Text size="20" weight="700" style={styles.statValue}>
                {session.totalSets}
              </Text>
              <Text size="12" color={getColor("mutedForeground")}>
                Completed Sets
              </Text>
            </Card>

            <Card style={styles.statCard}>
              <FlameIcon size={20} color={getColor("danger")} />
              <Text size="20" weight="700" style={styles.statValue}>
                {session.totalReps}
              </Text>
              <Text size="12" color={getColor("mutedForeground")}>
                Total Reps
              </Text>
            </Card>
          </View>

          {/* Completed Exercises Breakdown */}
          <View style={styles.exerciseSection}>
            <Title size="16" style={styles.sectionTitle}>
              Exercises ({session.exercises.length})
            </Title>
            {session.exercises.map((ex, eIdx) => {
              const completedSets = ex.sets.filter((s) => s.completed);
              return (
                <View key={`ex-summary-${eIdx}`} style={styles.exerciseSummaryRow}>
                  <View style={styles.exSummaryLeft}>
                    <Text size="14" weight="600">
                      {ex.exerciseName}
                    </Text>
                    <Text size="12" color={getColor("mutedForeground")}>
                      {completedSets.length} sets completed
                    </Text>
                  </View>

                  <View style={styles.setsChipsRow}>
                    {completedSets.slice(0, 4).map((s, sIdx) => {
                      const displayWeight = isImperial
                        ? Math.round(s.weight * 2.20462)
                        : Math.round(s.weight);
                      return (
                        <View key={`chip-${sIdx}`} style={styles.setChip}>
                          <Text size="12" weight="600" color={getColor("accent")}>
                            {displayWeight}{unit} × {s.reps}
                          </Text>
                        </View>
                      );
                    })}
                  </View>
                </View>
              );
            })}
          </View>
        </ScrollView>

        {/* Footer */}
        <View style={styles.footer}>
          <Button onPress={handleClose} size="lg" style={styles.doneBtn}>
            <Text size="16" weight="700" color={getColor("onColor")}>
              Save to Logbook
            </Text>
          </Button>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: getColor("background"),
  },
  scrollContent: {
    padding: 20,
    paddingTop: 48,
    paddingBottom: 100,
  },
  hero: {
    alignItems: "center",
    marginBottom: 24,
  },
  trophyCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: getColor("warning", 0.15),
    borderWidth: 2,
    borderColor: getColor("warning"),
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
  },
  heroTitle: {
    marginBottom: 4,
  },
  prsSection: {
    marginBottom: 20,
    backgroundColor: getColor("warning", 0.08),
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: getColor("warning", 0.25),
  },
  sectionHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 12,
  },
  prCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 8,
  },
  prBadge: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: getColor("warning", 0.2),
    alignItems: "center",
    justifyContent: "center",
  },
  prInfo: {
    flex: 1,
  },
  statsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
    marginBottom: 24,
  },
  statCard: {
    width: "48%",
    padding: 16,
    alignItems: "center",
    borderRadius: 16,
  },
  statValue: {
    marginVertical: 4,
  },
  exerciseSection: {
    marginTop: 8,
  },
  sectionTitle: {
    marginBottom: 12,
  },
  exerciseSummaryRow: {
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderColor: getColor("secondary"),
  },
  exSummaryLeft: {
    marginBottom: 6,
  },
  setsChipsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  setChip: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    backgroundColor: getColor("accent", 0.1),
  },
  footer: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    padding: 16,
    backgroundColor: getColor("background"),
    borderTopWidth: 1,
    borderColor: getColor("secondary"),
  },
  doneBtn: {
    backgroundColor: getColor("success"),
    borderRadius: 14,
  },
});
