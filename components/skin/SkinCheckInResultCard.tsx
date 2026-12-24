import { AlertCircleIcon, InfoIcon } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import Button from "@/components/ui/Button";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import { space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import type { SkinObservationBand, SkinPhotoAnalysisResponse } from "@/shared/api";
import type { SkinConcern } from "@/shared/domain";
import { SKIN_CONCERN_COPY } from "@/shared/skin/skinFood";

type Props = {
  result: SkinPhotoAnalysisResponse;
  onApplyConcerns?: (concerns: SkinConcern[]) => void;
};

const BAND_LABEL: Record<SkinObservationBand, string> = {
  none: "None seen",
  mild: "Mild",
  moderate: "Moderate",
  noticeable: "Noticeable",
};

/** Displays non-diagnostic visible skin check-in observations and derm escalation guidance. */
export default function SkinCheckInResultCard({ result, onApplyConcerns }: Props) {
  const { color } = useColors();

  if (result.photoQuality !== "ok" || !result.observations) {
    return (
      <Surface padding="md" style={styles.card}>
        <View style={styles.row}>
          <InfoIcon size={18} color={color("warning")} style={styles.icon} />
          <View style={styles.flex}>
            <Text variant="subhead" weight="700">
              Let’s retake that photo
            </Text>
            <Text variant="caption" tone="textSecondary">
              {result.qualityHint ?? result.summary}
            </Text>
          </View>
        </View>
      </Surface>
    );
  }

  const obs = result.observations;
  const rows: readonly { label: string; band: SkinObservationBand }[] = [
    { label: "Oiliness / shine", band: obs.oiliness },
    { label: "Dryness / flaking", band: obs.dryness },
    { label: "Visible breakouts", band: obs.visibleBreakouts },
    { label: "Redness", band: obs.redness },
    { label: "Uneven tone", band: obs.unevenTone },
  ];

  return (
    <View style={styles.stack}>
      <Surface padding="md" style={styles.card}>
        <Text variant="headline" weight="700">
          Visible observations
        </Text>
        <Text variant="subhead" tone="textSecondary">
          {result.summary}
        </Text>
        {result.confidence !== undefined ? (
          <Text variant="caption" tone="textTertiary">
            Photo detail clarity:{" "}
            {result.confidence >= 0.75
              ? "High"
              : result.confidence >= 0.45
                ? "Moderate"
                : "Low — try brighter daylight for clearer detail"}
          </Text>
        ) : null}
        <View style={styles.obsList}>
          {rows.map((row) => (
            <View key={row.label} style={styles.obsRow}>
              <Text variant="subhead" tone="textSecondary">
                {row.label}
              </Text>
              <Text variant="subhead" weight="600">
                {BAND_LABEL[row.band]}
              </Text>
            </View>
          ))}
        </View>

        {result.suggestedConcerns.length > 0 && onApplyConcerns ? (
          <View style={styles.suggestBox}>
            <Text variant="caption" tone="textSecondary">
              Suggested focus:{" "}
              {result.suggestedConcerns.map((c) => SKIN_CONCERN_COPY[c].label).join(" · ")}
            </Text>
            <Button
              variant="secondary"
              onPress={() => {
                onApplyConcerns(result.suggestedConcerns);
              }}
            >
              Update my skin concerns
            </Button>
          </View>
        ) : null}
      </Surface>

      <Surface padding="md" style={styles.card} accessibilityRole="summary">
        <View style={styles.row}>
          {result.escalateToDerm ? (
            <AlertCircleIcon size={18} color={color("warning")} style={styles.icon} />
          ) : (
            <InfoIcon size={18} color={color("textSecondary")} style={styles.icon} />
          )}
          <Text variant="caption" tone="textSecondary" style={styles.flex}>
            {result.disclaimer}
          </Text>
        </View>
      </Surface>
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: space.md },
  card: { gap: space.sm },
  row: { flexDirection: "row", alignItems: "flex-start", gap: space.sm },
  icon: { marginTop: 2 },
  flex: { flex: 1, minWidth: 0 },
  obsList: { gap: space.xs, paddingTop: space.xs },
  obsRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space.md,
  },
  suggestBox: { gap: space.xs, paddingTop: space.sm },
});
