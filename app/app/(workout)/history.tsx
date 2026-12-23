import { HistoryIcon } from "lucide-react-native";
import { useMemo } from "react";
import { SectionList, StyleSheet, View } from "react-native";
import EmptyState from "@/components/ui/EmptyState";
import { ScreenMain } from "@/components/ui/screen/ScreenMain";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import SessionRow from "@/components/workout/train/SessionRow";
import { useWorkoutSession } from "@/context/WorkoutSessionContext";
import { getFirstDayOfWeek } from "@/lib/db/repositories/settingsRepository";
import { useVisitTime } from "@/lib/progress/useProgress";
import useWeightUnit from "@/lib/units/useWeightUnit";
import { gutter, radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { durationText, historyWeeks, monthTotals } from "@/lib/workout/historyWeeks";
import { workoutHighlightMap } from "@/lib/workout/workoutHighlight";
import { useSafeAreaInsets } from "react-native-safe-area-context";

/** TR-14: every workout, by week (virtualized SectionList + O(N) highlights). */
export default function WorkoutHistoryScreen() {
  const now = useVisitTime();
  const insets = useSafeAreaInsets();
  const { color } = useColors();
  const unit = useWeightUnit();
  const { workoutHistory } = useWorkoutSession();
  const month = useMemo(() => monthTotals(workoutHistory, now), [workoutHistory, now]);
  const highlights = useMemo(() => workoutHighlightMap(workoutHistory, unit), [workoutHistory, unit]);
  const sections = useMemo(
    () =>
      historyWeeks(workoutHistory, now, getFirstDayOfWeek()).map((week) => ({
        key: week.key,
        title: week.label,
        data: week.sessions,
      })),
    [workoutHistory, now],
  );

  if (workoutHistory.length === 0) {
    return (
      <ScreenMain edges={[]}>
        <View style={styles.empty}>
          <EmptyState icon={HistoryIcon} title="No workouts yet" message="Finish one on Train and it shows up here." />
        </View>
      </ScreenMain>
    );
  }

  return (
    <ScreenMain edges={[]}>
      <SectionList
        sections={sections}
        keyExtractor={(item) => item.id}
        initialNumToRender={12}
        windowSize={5}
        removeClippedSubviews
        stickySectionHeadersEnabled={false}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.content,
          { paddingBottom: insets.bottom + space.xl },
        ]}
        ListHeaderComponent={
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
        }
        renderSectionHeader={({ section }) => (
          <Text variant="caption" weight="700" tone="textSecondary" style={styles.sectionTitle}>
            {section.title}
          </Text>
        )}
        renderItem={({ item, index, section }) => {
          const isFirst = index === 0;
          const isLast = index === section.data.length - 1;
          return (
            <View
              style={[
                styles.rowWrap,
                { backgroundColor: color("surface") },
                isFirst && styles.rowFirst,
                isLast && styles.rowLast,
                !isLast && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: color("border") },
              ]}
            >
              <SessionRow
                session={item}
                history={workoutHistory}
                highlight={highlights.get(item.id)?.short ?? null}
              />
            </View>
          );
        }}
      />
    </ScreenMain>
  );
}

const styles = StyleSheet.create({
  empty: { flex: 1, paddingHorizontal: gutter, paddingTop: space.xl },
  content: { paddingHorizontal: gutter, paddingTop: space.md },
  month: { flexDirection: "row", gap: space.md, marginBottom: space.md },
  flex: { flexGrow: 1, flexShrink: 1, minWidth: 0 },
  // Takes spare width too: Android measures the number a little narrower than it draws.
  end: { flexGrow: 1, flexShrink: 0 },
  endText: { textAlign: "right" },
  sectionTitle: { marginTop: space.md, marginBottom: space.xs, paddingHorizontal: space.xs },
  rowWrap: { overflow: "hidden" },
  rowFirst: { borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg },
  rowLast: { borderBottomLeftRadius: radius.lg, borderBottomRightRadius: radius.lg },
});
