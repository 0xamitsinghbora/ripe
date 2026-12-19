import { DropletIcon, HandIcon, SoupIcon, UtensilsIcon, type LucideIcon } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import PressableScale from "@/components/ui/PressableScale";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import type { HandyMeasure } from "@/lib/meal/portions";
import { space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";

const ICONS: Record<HandyMeasure["key"], LucideIcon> = {
  katori: SoupIcon,
  glass: DropletIcon,
  tbsp: UtensilsIcon,
  palm: HandIcon,
};

/** Amounts in what's in the kitchen. A tap sets the amount. */
export default function HandyMeasures({ measures, onPick }: { measures: readonly HandyMeasure[]; onPick: (grams: number) => void }) {
  const { color } = useColors();
  return (
    <View style={styles.section}>
      <Text weight="700">Handy measures</Text>
      <View style={styles.row}>
        {measures.map((measure) => {
          const Glyph = ICONS[measure.key];
          return (
            <PressableScale
              key={measure.key}
              feedback="selection"
              accessibilityRole="button"
              accessibilityLabel={`Set to ${measure.name}, ${measure.amount}`}
              onPress={() => {
                onPick(measure.grams);
              }}
              style={styles.cell}
            >
              <Surface padding="none" style={styles.card}>
                <Glyph size={22} color={color("textSecondary")} />
                <Text variant="caption" weight="700">
                  {measure.name}
                </Text>
                <Text variant="caption" tone="textSecondary" style={styles.amount}>
                  {measure.amount}
                </Text>
              </Surface>
            </PressableScale>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: space.sm },
  row: { flexDirection: "row", gap: space.sm },
  cell: { flex: 1, minWidth: 0 },
  card: { alignItems: "center", gap: space.xs, paddingVertical: space.md, paddingHorizontal: 6, minHeight: 92 },
  amount: { textAlign: "center" },
});
