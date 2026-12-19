import { HistoryIcon } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import EmptyState from "@/components/ui/EmptyState";
import ListSection from "@/components/ui/ListSection";
import { ScreenMain, ScreenMainScrollView } from "@/components/ui/screen/ScreenMain";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import SessionRow from "@/components/workout/train/SessionRow";
import { useWorkoutSession } from "@/context/WorkoutSessionContext";
import { getFirstDayOfWeek } from "@/lib/db/repositories/settingsRepository";
import { useVisitTime } from "@/lib/progress/useProgress";
import { space } from "@/lib/ui/tokens";
import { durationText, historyWeeks, monthTotals } from "@/lib/workout/historyWeeks";

/** TR-14: every workout, by week. */
export default function WorkoutHistoryScreen() {
  const now = useVisitTime();
  const { workoutHistory } = useWorkoutSession();
  const month = monthTotals(workoutHistory, now);

  return (
    <ScreenMain edges={[]}>
      <ScreenMainScrollView safeAreaProps={{ edges: ["left", "right", "bottom"] }}>
        {workoutHistory.length === 0 ? (
          <EmptyState icon={HistoryIcon} title="No workouts yet" message="Finish one on Train and it shows up here." />
        ) : (
          <View style={styles.stack}>
            <Surface style={styles.month}>
              <View style={styles.flex}>
                <Text variant="caption" tone="textSecondary">
                  This month
                </Text>
                <Text variant="title1" weight="800" numeric>
                  {month.count === 1 ? "1 workout" : `${month.count} workouts`}
                </Text>
              </View>
              <View style={styles.end}>
                <Text variant="caption" tone="textSecondary" style={styles.endText}>
                  Total
                </Text>
                <Text variant="title1" weight="800" numeric numberOfLines={1} style={styles.endText}>
                  {durationText(month.seconds)}
                </Text>
              </View>
            </Surface>
            {historyWeeks(workoutHistory, now, getFirstDayOfWeek()).map((week) => (
              <ListSection key={week.key} title={week.label}>
                {week.sessions.map((session) => (
                  <SessionRow key={session.id} session={session} history={workoutHistory} />
                ))}
              </ListSection>
            ))}
          </View>
        )}
      </ScreenMainScrollView>
    </ScreenMain>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 14 },
  month: { flexDirection: "row", gap: space.md },
  flex: { flexGrow: 1, flexShrink: 1, minWidth: 0 },
  // Takes spare width too: Android measures the number a little narrower than it draws.
  end: { flexGrow: 1, flexShrink: 0 },
  endText: { textAlign: "right" },
});
