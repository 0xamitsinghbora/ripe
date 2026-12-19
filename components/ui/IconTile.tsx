import { StyleSheet, View } from "react-native";
import type { LucideIcon } from "lucide-react-native";
import { continuousCurve, type FamilyKey } from "@/lib/ui/tokens";
import useColorFamily from "@/lib/ui/useColorFamily";

type Props = { family: FamilyKey; icon: LucideIcon; size?: number };

/** A square icon tile in a colour family: pale background, ink icon. Decorative. */
export default function IconTile({ family, icon: Glyph, size = 44 }: Props) {
  const { tint, ink } = useColorFamily(family);
  return (
    <View
      style={[
        styles.tile,
        continuousCurve,
        { width: size, height: size, borderRadius: size * 0.32, backgroundColor: tint },
      ]}
    >
      <Glyph size={size * 0.46} strokeWidth={2} color={ink} />
    </View>
  );
}

const styles = StyleSheet.create({
  tile: { alignItems: "center", justifyContent: "center", flexShrink: 0 },
});
