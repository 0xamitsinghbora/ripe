import { HeartHandshakeIcon } from "lucide-react-native";
import { StyleSheet, View, type ViewStyle } from "react-native";
import Surface from "./Surface";
import Text from "./Text";
import type { SafetyGate } from "@/shared/safety";
import { useTranslation } from "@/lib/i18n";
import { space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";

/**
 * Shown where targets, plans or body numbers would be, for someone behind a
 * safety gate: who guides them instead (OB-GYN, doctor, care team), with no
 * numbers in it.
 */
export default function SafetyNotice({
  gate,
  missedPeriods = false,
  style,
}: {
  gate: SafetyGate;
  /** Periods stopped while dieting or training hard: says which doctor and why (ISS-031). */
  missedPeriods?: boolean;
  style?: ViewStyle;
}) {
  const { t } = useTranslation();
  const { color } = useColors();
  return (
    <Surface style={[styles.card, style]} accessibilityRole="summary">
      <View style={styles.row}>
        <HeartHandshakeIcon size={22} strokeWidth={1.75} color={color("accent")} />
        <Text variant="headline" style={styles.flex}>
          {t(`safetyGate.${gate}.title`)}
        </Text>
      </View>
      <Text variant="subhead" tone="textSecondary">
        {t(`safetyGate.${gate}.body`)}
      </Text>
      {missedPeriods ? (
        <Text variant="subhead" tone="textSecondary">
          {t("safetyGate.missedPeriods")}
        </Text>
      ) : null}
      <Text variant="caption" tone="textTertiary">
        {t("safetyGate.change")}
      </Text>
    </Surface>
  );
}

const styles = StyleSheet.create({
  card: { width: "100%", gap: space.sm },
  row: { flexDirection: "row", alignItems: "center", gap: space.sm },
  flex: { flex: 1 },
});
