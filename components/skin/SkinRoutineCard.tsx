import { InfoIcon } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import ListRow from "@/components/ui/ListRow";
import ListSection from "@/components/ui/ListSection";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import { space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import type { SkinRoutine } from "@/shared/skin/skinRoutine";
import { SKIN_DERM_LINE } from "@/shared/skin/skinSafety";

type Props = {
  routine: SkinRoutine;
};

/**
 * Displays the AM/PM product-type routine as two ListSections, followed by
 * plain intro notes and the calm dermatologist guidance line.
 */
export default function SkinRoutineCard({ routine }: Props) {
  const { color } = useColors();

  return (
    <View style={styles.stack}>
      <ListSection title="Morning">
        {routine.am.map((step) => (
          <ListRow key={`am-${step.kind}`} title={step.label} subtitle={step.detail} chevron={false} />
        ))}
      </ListSection>

      <ListSection title="Evening">
        {routine.pm.map((step) => (
          <ListRow key={`pm-${step.kind}`} title={step.label} subtitle={step.detail} chevron={false} />
        ))}
      </ListSection>

      <View style={styles.notes}>
        {routine.notes.map((note) => (
          <Text key={note} variant="caption" tone="textSecondary">
            {note}
          </Text>
        ))}
      </View>

      <Surface style={styles.derm} accessibilityRole="summary">
        <InfoIcon size={18} color={color("textSecondary")} style={styles.icon} />
        <Text variant="caption" tone="textSecondary" style={styles.flex}>
          {SKIN_DERM_LINE}
        </Text>
      </Surface>
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: space.lg },
  notes: { gap: space.xs, paddingHorizontal: space.xs },
  derm: { flexDirection: "row", alignItems: "flex-start", gap: space.sm },
  icon: { marginTop: 2 },
  flex: { flex: 1, minWidth: 0 },
});
