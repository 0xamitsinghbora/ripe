import { StyleSheet, View } from "react-native";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import { space } from "@/lib/ui/tokens";
import type { MealRecipe } from "@/shared/api";
import { formatInteger } from "@/shared/math";

/** Calories, protein and fat of one serving, side by side. */
export default function RecipeNumbers({ nutrition }: { nutrition: NonNullable<MealRecipe["nutrition"]> }) {
  const { calories, macros } = nutrition;
  const cards = [
    { label: "kcal", value: formatInteger(calories) },
    { label: "protein", value: `${Math.round(macros.protein)} g`, tint: "protein" as const },
    { label: "fat", value: `${Math.round(macros.fat)} g`, tint: "fat" as const },
  ];
  return (
    <View style={styles.row}>
      {cards.map((card) => (
        <Surface key={card.label} padding="md" tone={card.tint ? "default" : "fill"} tint={card.tint} style={styles.card}>
          <Text variant="headline" weight="800" numeric>
            {card.value}
          </Text>
          <Text variant="caption">{card.label}</Text>
        </Surface>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", gap: space.sm },
  card: { flex: 1, minWidth: 0 },
});
