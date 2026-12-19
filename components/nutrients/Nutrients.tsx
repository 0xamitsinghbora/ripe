import { useMemo } from "react";
import { FlatList, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Text from "@/components/ui/Text";
import { nutrientGroups, type NutrientRow, type NutrientTargets } from "@/lib/nutrition/nutrientRows";
import { nutrientStatus, type NutrientPeriod, type NutrientStatus } from "@/lib/nutrition/nutrientStatus";
import { gutter, space } from "@/lib/ui/tokens";
import type { Nutrients as NutrientsData } from "@/shared/domain";
import NutrientCard from "./NutrientCard";

type Item =
  | { type: "title"; key: string; text: string }
  | { type: "card"; key: string; row: NutrientRow & { target: number }; status: NutrientStatus };

type Props = {
  nutrients: NutrientsData;
  targets: NutrientTargets;
  period: NutrientPeriod;
  header?: React.ReactElement;
  /** Shown instead of the cards when there is nothing to add up. */
  empty?: string;
};

/** A card per nutrient, the ones worth a look first. A list: the first cards paint at once. */
export default function Nutrients({ nutrients, targets, period, header, empty }: Props) {
  const insets = useSafeAreaInsets();
  const items = useMemo(() => {
    const { main, watch, small } = nutrientGroups(nutrients, targets);
    const cards = [...main, ...watch, ...small].flatMap((row): Extract<Item, { type: "card" }>[] =>
      row.target
        ? [{ type: "card", key: row.id, row: { ...row, target: row.target }, status: nutrientStatus(row.value, row.target, row.kind, period) }]
        : [],
    );
    const attention = cards.filter((card) => card.status.needsAttention);
    if (attention.length === 0) return cards;
    return [
      { type: "title", key: "look", text: "Worth a look" } satisfies Item,
      ...attention,
      { type: "title", key: "fine", text: "The rest" } satisfies Item,
      ...cards.filter((card) => !card.status.needsAttention),
    ];
  }, [nutrients, targets, period]);

  return (
    <FlatList<Item>
      data={empty ? [] : items}
      keyExtractor={(item) => item.key}
      renderItem={({ item }) =>
        item.type === "title" ? (
          <Text variant="overline" tone="textSecondary" accessibilityRole="header" style={styles.title}>
            {item.text}
          </Text>
        ) : (
          <NutrientCard row={item.row} status={item.status} />
        )
      }
      ListHeaderComponent={header}
      ListEmptyComponent={
        <View style={styles.empty}>
          <Text tone="textSecondary" style={styles.emptyText}>
            {empty ?? "Only calories are known for what you ate, so there is nothing to show here."}
          </Text>
        </View>
      }
      initialNumToRender={6}
      showsVerticalScrollIndicator={false}
      contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + space["2xl"] }]}
    />
  );
}

const styles = StyleSheet.create({
  list: { paddingHorizontal: gutter, gap: 10 },
  title: { paddingTop: space.sm, paddingStart: space.xs },
  empty: { paddingVertical: space["3xl"], alignItems: "center" },
  emptyText: { textAlign: "center" },
});
