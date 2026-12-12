import { InfoIcon } from "lucide-react-native";
import { StyleSheet, View, type ViewStyle } from "react-native";
import Text from "./Text";
import { useTranslation } from "@/lib/i18n";
import { openLegalPage } from "@/lib/legal";
import { space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";

/**
 * "Estimates, not medical advice", under body assessments, goals and targets.
 * Tapping it opens the terms, which say who should see a doctor first.
 */
export default function MedicalDisclaimer({ style }: { style?: ViewStyle }) {
  const { t } = useTranslation();
  const { color } = useColors();
  return (
    <View style={[styles.row, style]}>
      <InfoIcon size={14} color={color("textTertiary")} style={styles.icon} />
      <Text
        variant="caption"
        tone="textTertiary"
        style={styles.text}
        accessibilityRole="link"
        onPress={() => { openLegalPage("terms"); }}
      >
        {t("medicalDisclaimer.short")}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", gap: space.xs, alignItems: "flex-start" },
  icon: { marginTop: 2 },
  text: { flex: 1 },
});
