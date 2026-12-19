import { HeartIcon } from "lucide-react-native";
import { useMemo } from "react";
import { StyleSheet, View } from "react-native";
import MacroTrend from "@/components/nutrition/MacroTrend";
import IconTile from "@/components/ui/IconTile";
import ListSection from "@/components/ui/ListSection";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import { ScreenMain, ScreenMainScrollView } from "@/components/ui/screen/ScreenMain";
import { useAllMealItems, useProfile } from "@/lib/db/hooks";
import { proteinToGo, topProteinSources } from "@/lib/nutrition/proteinToday";
import useLastSevenDays from "@/lib/nutrition/useLastSevenDays";
import { radius, space } from "@/lib/ui/tokens";
import useColorFamily from "@/lib/ui/useColorFamily";
import useColors from "@/lib/ui/useColors";

/** TD-16: today's protein and how to close the gap, where it comes from, and the week. */
export default function ProteinScreen() {
  const { color, scheme } = useColors();
  const { ink, data: bar } = useColorFamily("protein");
  const { targets, data } = useProfile();
  const week = useLastSevenDays("protein");
  const items = useAllMealItems();
  const today = week.days.at(-1)?.value ?? 0;
  const { weekMeals, loggedDays } = week;
  const sources = useMemo(() => {
    const ids = new Set(weekMeals.flat().map((meal) => meal.id));
    return topProteinSources(items.filter((item) => ids.has(item.mealId)), loggedDays);
  }, [items, weekMeals, loggedDays]);
  const ratio = targets.protein > 0 ? Math.min(1, today / targets.protein) : 0;

  return (
    <ScreenMain edges={[]}>
      <ScreenMainScrollView safeAreaProps={{ edges: ["left", "right", "bottom"] }}>
        <View style={styles.stack}>
          <Surface tint="protein" padding="lg" style={styles.card}>
            <Text variant="caption" weight="700" color={ink}>
              Today
            </Text>
            <View style={styles.row}>
              <Text variant="display" color={ink} numeric>
                {Math.round(today)}
              </Text>
              <Text weight="600" color={ink} numeric>
                {`of ${Math.round(targets.protein)} g`}
              </Text>
            </View>
            <View style={[styles.track, { backgroundColor: color("white", scheme === "dark" ? 0.1 : 0.75) }]}>
              <View style={[styles.fill, { width: `${ratio * 100}%`, backgroundColor: bar }]} />
            </View>
            <Text variant="subhead" weight="600" color={ink}>
              {proteinToGo(today, targets.protein, data?.dietaryPreference, data?.allergies ?? [])}
            </Text>
          </Surface>
          {sources.length > 0 ? (
            <ListSection title="Top sources, last 7 days">
              {sources.map((source) => (
                <View
                  key={source.name}
                  accessible
                  accessibilityLabel={`${source.name}, ${source.gramsPerDay} grams a day`}
                  style={styles.source}
                >
                  <IconTile family="protein" icon={HeartIcon} />
                  <Text weight="600" numberOfLines={2} style={styles.name}>
                    {source.name}
                  </Text>
                  <Text variant="subhead" tone="textSecondary" numeric>
                    {`${source.gramsPerDay} g a day`}
                  </Text>
                </View>
              ))}
            </ListSection>
          ) : null}
          <MacroTrend macro="protein" title="Protein" unit="g" target={targets.protein} week={week} />
        </View>
      </ScreenMainScrollView>
    </ScreenMain>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 14 },
  card: { gap: space.sm },
  row: { flexDirection: "row", flexWrap: "wrap", alignItems: "baseline", gap: space.sm },
  track: { height: 8, borderRadius: radius.full, overflow: "hidden" },
  fill: { height: 8, borderRadius: radius.full },
  source: { minHeight: 64, flexDirection: "row", alignItems: "center", gap: space.md, padding: space.md, paddingEnd: space.lg },
  name: { flex: 1, minWidth: 0 },
});
