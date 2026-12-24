import { useMemo, useState } from "react";
import { FlatList, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import WeeklySummaryCard from "@/components/progress/WeeklySummaryCard";
import WeeklySummaryRow from "@/components/progress/WeeklySummaryRow";
import SegmentedControl from "@/components/ui/SegmentedControl";
import Text from "@/components/ui/Text";
import { ScreenMain } from "@/components/ui/screen/ScreenMain";
import { useProfile } from "@/lib/db/hooks";
import { useVisitTime } from "@/lib/progress/useProgress";
import useWeeklySummary from "@/lib/progress/useWeeklySummary";
import { gutter, space } from "@/lib/ui/tokens";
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
            <Text variant="caption" tone="textSecondary">
              Steps and sleep sync automatically from Health Connect. Unlogged days are omitted from averages.
            </Text>
          </View>
        }
        renderItem={({ item }) => (
          <View style={styles.rowWrap}>
            <WeeklySummaryRow row={item} system={data?.measurementSystem} />
          </View>
        )}
      />
    </ScreenMain>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: gutter, paddingTop: space.md },
  header: { gap: space.md, marginBottom: space.md },
  rowWrap: { marginBottom: space.sm },
});
