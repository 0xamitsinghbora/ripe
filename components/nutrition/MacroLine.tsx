import { StyleSheet, View } from "react-native";
import Text from "@/components/ui/Text";
import { radius, space, type FamilyKey } from "@/lib/ui/tokens";
import useColorFamily from "@/lib/ui/useColorFamily";
import type { Macros } from "@/shared/domain";

function Part({ family, text }: { family: FamilyKey; text: string }) {
  const { data } = useColorFamily(family);
  return (
    <View style={styles.part}>
      <View style={[styles.dot, { backgroundColor: data }]} />
      <Text variant="caption" weight="600" tone="textSecondary" numeric>
        {text}
      </Text>
    </View>
  );
}

/** "• 28 g protein • 60 g carbs • 12 g fat", for where three cards would be too much. */
export default function MacroLine({ macros }: { macros: Pick<Macros, "protein" | "carbs" | "fat"> }) {
  return (
    <View style={styles.row}>
      <Part family="protein" text={`${Math.round(macros.protein)} g protein`} />
      <Part family="carbs" text={`${Math.round(macros.carbs)} g carbs`} />
      <Part family="fat" text={`${Math.round(macros.fat)} g fat`} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", flexWrap: "wrap", columnGap: space.md, rowGap: space.xs },
  part: { flexDirection: "row", alignItems: "center", gap: 6 },
  dot: { width: 8, height: 8, borderRadius: radius.full },
});
