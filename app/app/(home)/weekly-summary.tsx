import { useEffect, useMemo, useRef, useState } from "react";
import { FlatList, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import DailyInputsSheet from "@/components/progress/DailyInputsSheet";
import WeeklySummaryCard from "@/components/progress/WeeklySummaryCard";
import WeeklySummaryRow from "@/components/progress/WeeklySummaryRow";
import Button from "@/components/ui/Button";
import SegmentedControl from "@/components/ui/SegmentedControl";
import Text from "@/components/ui/Text";
import { ScreenMain } from "@/components/ui/screen/ScreenMain";
import { trackEvent } from "@/lib/analytics";
import { useProfile } from "@/lib/db/hooks";
import { dayKeyFromDate } from "@/lib/db/repositories/dailyInputsRepository";
import { useVisitTime } from "@/lib/progress/useProgress";
import useWeeklySummary from "@/lib/progress/useWeeklySummary";
import { gutter, space } from "@/lib/ui/tokens";
import { dayRollover } from "@/shared/domain";
import type { WeeklySummaryRow as RowData } from "@/shared/progress/weeklySummary";

const LATEST = "Latest first";
const OLDEST = "Week 1 → 52";

/** Multi-week Fitness OS summary: inputs and outputs side-by-side for up to 52 weeks. */
export default function WeeklySummaryScreen() {
  const insets = useSafeAreaInsets();
  const now = useVisitTime();
  const { data } = useProfile();
  const summary = useWeeklySummary(now, 52);
  const [order, setOrder] = useState(LATEST);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const trackedRef = useRef(false);

  const todayKey = dayKeyFromDate(now - dayRollover(data) * 60_000);

  useEffect(() => {
    if (trackedRef.current) return;
    trackedRef.current = true;
    const weeksWithData = summary.weeks.filter(
      (w) =>
        w.daysLogged > 0 ||
        w.avgWeightKg !== undefined ||
        w.avgSteps !== undefined ||
        w.avgSleepHours !== undefined ||
        w.workouts > 0,
    ).length;
    trackEvent("weekly_summary_viewed", { weeks_with_data: weeksWithData });
  }, [summary.weeks]);

  const rows = useMemo<RowData[]>(
    () => (order === LATEST ? [...summary.weeks].reverse() : summary.weeks),
    [summary.weeks, order],
  );

  return (
    <ScreenMain edges={[]}>
      <FlatList
        data={rows}
        keyExtractor={(item) => String(item.start)}
        initialNumToRender={10}
        windowSize={7}
        removeClippedSubviews
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + space.xl }]}
        ListHeaderComponent={
          <View style={styles.header}>
            <WeeklySummaryCard summary={summary} system={data?.measurementSystem} />
            <SegmentedControl options={[LATEST, OLDEST]} selectedOption={order} onChange={setOrder} />
            <View style={styles.noteRow}>
              <Text variant="caption" tone="textSecondary" style={styles.noteText}>
                Steps and sleep sync automatically from Health Connect. Unlogged days are omitted from averages.
              </Text>
              <Button
                variant="text"
                size="sm"
                onPress={() => {
                  setIsEditOpen(true);
                }}
              >
                Adjust today / stress
              </Button>
            </View>
          </View>
        }
        renderItem={({ item }) => (
          <View style={styles.rowWrap}>
            <WeeklySummaryRow row={item} system={data?.measurementSystem} />
          </View>
        )}
      />
      <DailyInputsSheet
        visible={isEditOpen}
        day={todayKey}
        onClose={() => {
          setIsEditOpen(false);
        }}
      />
    </ScreenMain>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: gutter, paddingTop: space.md },
  header: { gap: space.md, marginBottom: space.md },
  noteRow: { gap: space.xs, alignItems: "flex-start" },
  noteText: { flexShrink: 1 },
  rowWrap: { marginBottom: space.sm },
});
