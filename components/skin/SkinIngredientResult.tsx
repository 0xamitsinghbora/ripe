import { AlertTriangleIcon, CheckCircle2Icon, ShieldAlertIcon } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import ListRow from "@/components/ui/ListRow";
import ListSection from "@/components/ui/ListSection";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import { space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import type {
  IngredientFlag,
  SkinIngredientAnalysisResponse,
} from "@/shared/skin/ingredients";

type Props = {
  analysis: SkinIngredientAnalysisResponse;
};

const FLAG_LABELS: Record<IngredientFlag, string> = {
  fragrance: "Fragrance",
  essential_oil: "Essential oil",
  drying_alcohol: "Drying alcohol",
  comedogenic_risk: "May clog pores",
  maternity_caution: "Maternity caution",
  active_conflict: "Routine overlap",
  barrier_support: "Barrier support",
  soothing: "Soothing",
};

/** Renders the deterministic INCI ingredient check summary, warnings, and rows. */
export default function SkinIngredientResult({ analysis }: Props) {
  const { color } = useColors();

  const cautionMeta =
    analysis.overallCaution === "high"
      ? { label: "High caution", tone: "danger" as const, Icon: ShieldAlertIcon }
      : analysis.overallCaution === "moderate"
        ? { label: "Moderate caution", tone: "warning" as const, Icon: AlertTriangleIcon }
        : { label: "Looks gentle", tone: "success" as const, Icon: CheckCircle2Icon };

  const CautionIcon = cautionMeta.Icon;

  return (
    <View style={styles.stack}>
      <Surface padding="md" style={styles.summary}>
        <View style={styles.summaryRow}>
          <CautionIcon size={20} color={color(cautionMeta.tone)} />
          <View style={styles.flex}>
            <Text variant="headline" weight="700">
              {cautionMeta.label}
            </Text>
            <Text variant="caption" tone="textSecondary" numeric>
              {analysis.recognizedCount} of {analysis.items.length} ingredients matched offline
            </Text>
          </View>
        </View>

        {analysis.warnings.length > 0 ? (
          <View style={styles.warnings}>
            {analysis.warnings.map((warning) => (
              <Text key={warning} variant="caption" tone="textSecondary">
                • {warning}
              </Text>
            ))}
          </View>
        ) : (
          <Text variant="caption" tone="textSecondary">
            No conflicts flagged with your current concerns and routine.
          </Text>
        )}
      </Surface>

      <ListSection title="Ingredients">
        {analysis.items.map((item, idx) => {
          const flagText = item.flags.map((f) => FLAG_LABELS[f]).join(" · ");
          const subtitleParts = [item.role];
          if (flagText) subtitleParts.push(flagText);
          if (item.note) subtitleParts.push(item.note);
          return (
            <ListRow
              key={`${item.normalizedKey}-${idx}`}
              title={item.name}
              subtitle={subtitleParts.join(" — ")}
              chevron={false}
            />
          );
        })}
      </ListSection>
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: space.lg },
  summary: { gap: space.sm },
  summaryRow: { flexDirection: "row", alignItems: "center", gap: space.sm },
  warnings: { gap: space.xs },
  flex: { flex: 1, minWidth: 0 },
});
