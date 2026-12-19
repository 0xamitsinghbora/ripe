import { useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import Chip from "@/components/ui/Chip";
import ListRow from "@/components/ui/ListRow";
import ListSection from "@/components/ui/ListSection";
import { ScreenMain, ScreenMainScrollView } from "@/components/ui/screen/ScreenMain";
import SegmentedControl from "@/components/ui/SegmentedControl";
import BodyweightTrend from "@/components/workout/charts/BodyweightTrend";
import LiftTrend from "@/components/workout/charts/LiftTrend";
import { useWorkoutSession } from "@/context/WorkoutSessionContext";
import { useVisitTime } from "@/lib/progress/useProgress";
import { gutter, space } from "@/lib/ui/tokens";
import { mainLifts, workoutsPerWeek } from "@/lib/workout/liftProgress";

const BODYWEIGHT = "Bodyweight";
const RANGES = { "1 month": { days: 30, range: "1M" }, "3 months": { days: 91, range: "3M" }, Year: { days: 365, range: "1Y" } } as const;
type RangeLabel = keyof typeof RANGES;

/** TR-15: how each lift, and the body, is changing. */
export default function ProgressStatisticsScreen() {
  const now = useVisitTime();
  const { workoutHistory } = useWorkoutSession();
  const lifts = mainLifts(workoutHistory);
  const [picked, setPicked] = useState(lifts.at(0) ?? BODYWEIGHT);
  const [label, setLabel] = useState<RangeLabel>("3 months");
  const { days, range } = RANGES[label];
  const since = now - days * 86_400_000;
  const average = workoutsPerWeek(workoutHistory, since, now);

  return (
    <ScreenMain edges={[]}>
      <ScreenMainScrollView safeAreaProps={{ edges: ["left", "right", "bottom"] }}>
        <View style={styles.stack}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.chips}
            contentContainerStyle={styles.chipsRow}
          >
            {[...lifts, BODYWEIGHT].map((name) => (
              <Chip
                key={name}
                label={name}
                accessibilityRole="radio"
                selected={name === picked}
                onPress={() => {
                  setPicked(name);
                }}
              />
            ))}
          </ScrollView>
          {picked === BODYWEIGHT ? (
            <BodyweightTrend range={range} />
          ) : (
            <LiftTrend name={picked} history={workoutHistory} since={since} />
          )}
          <SegmentedControl
            size="md"
            options={Object.keys(RANGES)}
            selectedOption={label}
            onChange={(next) => {
              setLabel(next as RangeLabel);
            }}
          />
          {average === null ? null : (
            <ListSection>
              <ListRow title="Workouts a week" value={`${average} on average`} />
            </ListSection>
          )}
        </View>
      </ScreenMainScrollView>
    </ScreenMain>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 14 },
  // The chips scroll under the screen's edge.
  chips: { marginHorizontal: -gutter },
  chipsRow: { paddingHorizontal: gutter, gap: space.sm, paddingVertical: space.xs },
});
