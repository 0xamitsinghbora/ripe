import { CheckIcon, CircleAlertIcon, InfoIcon, type LucideIcon } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import Icon from "@/components/ui/Icon";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import { radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { verdictHeadline, type ProductVerdict, type VerdictReason } from "@/shared/nutrition/productVerdict";

const REASON_ICON: Record<VerdictReason["kind"], LucideIcon> = {
  minus: CircleAlertIcon,
  plus: CheckIcon,
  note: InfoIcon,
};

/** Is it good for you? In words: an ink pill when it needs attention, grey when it doesn't. */
export default function ProductVerdictCard({ verdict }: { verdict: ProductVerdict }) {
  const { color } = useColors();
  const needsAttention = verdict.level === "limit" || verdict.level === "avoid";

  return (
    <Surface padding="lg" style={styles.card}>
      <View style={styles.top}>
        <View style={[styles.pill, { backgroundColor: color(needsAttention ? "accent" : "fill") }]}>
          <Text variant="caption" weight="700" color={color(needsAttention ? "onAccent" : "textSecondary")}>
            {verdictHeadline(verdict.level)}
          </Text>
        </View>
        <Text
          variant="caption"
          tone="textSecondary"
          numeric
          accessibilityLabel={`Health score ${verdict.healthScore} out of 100`}
        >
          {`${verdict.healthScore} / 100`}
        </Text>
      </View>
      {verdict.reasons.map((reason) => (
        <View key={reason.text} style={styles.reason}>
          <View style={styles.icon}>
            <Icon icon={REASON_ICON[reason.kind]} size="sm" tone={reason.kind === "minus" ? "text" : "textSecondary"} />
          </View>
          <Text variant="callout" weight={reason.kind === "minus" ? "600" : "500"} style={styles.grow}>
            {reason.text}
          </Text>
        </View>
      ))}
    </Surface>
  );
}

const styles = StyleSheet.create({
  card: { gap: space.md },
  top: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: space.md },
  pill: { paddingHorizontal: space.md, paddingVertical: 6, borderRadius: radius.full },
  reason: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  icon: { paddingTop: 3 },
  grow: { flex: 1, minWidth: 0 },
});
