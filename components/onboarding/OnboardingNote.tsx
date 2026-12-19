import { StyleSheet, View } from "react-native";
import type { LucideIcon } from "lucide-react-native";
import Text from "@/components/ui/Text";
import { space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";

/** A quiet line under an answer: an icon and one sentence. */
export default function OnboardingNote({ icon: Icon, children }: { icon: LucideIcon; children: string }) {
  const { color } = useColors();
  return (
    <View style={styles.row}>
      <Icon size={18} strokeWidth={2} color={color("textSecondary")} />
      <Text variant="caption" tone="textSecondary" style={styles.text}>
        {children}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", gap: space.sm, paddingHorizontal: space.xs },
  text: { flex: 1, minWidth: 0 },
});
