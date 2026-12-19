import { StyleSheet, View } from "react-native";
import PressableScale from "@/components/ui/PressableScale";
import Text from "@/components/ui/Text";
import type { ResolvedPaywallPlan } from "@/lib/pricing/purchases";
import { continuousCurve, radius, shadowFor, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";

const NAMES: Partial<Record<ResolvedPaywallPlan["kind"], string>> = { annual: "Yearly", monthly: "Monthly" };

function detailOf(plan: ResolvedPaywallPlan): string {
  switch (plan.kind) {
    case "annual":
      return `${plan.monthlyEquivalentFormatted.replace(" / mo", "")} a month`;
    case "monthly":
      return "Cancel any time";
    case "squad":
      return `a month for ${plan.seats} people`;
    default:
      return plan.period === "3_months" ? "for 3 months" : "for the first month";
  }
}

type Props = { plan: ResolvedPaywallPlan; selected: boolean; onPress: () => void };

/** One plan: its price, what that comes to, and the saving. Selected: an ink ring. */
export default function PlanCard({ plan, selected, onPress }: Props) {
  const { color, scheme } = useColors();
  const name = NAMES[plan.kind] ?? (plan.kind === "squad" ? "Squad" : plan.title);
  const price = plan.storePriceFormatted ?? plan.priceFormatted;
  const detail = detailOf(plan);
  const saving = plan.savingsPercent ? `Save ${plan.savingsPercent}%` : undefined;
  return (
    <PressableScale
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={[name, price, detail, saving].filter(Boolean).join(", ")}
      style={[
        styles.card,
        continuousCurve,
        {
          backgroundColor: color("surface"),
          // Always 2px, so selecting doesn't move the content.
          borderColor: color(selected ? "text" : "surface"),
          boxShadow: shadowFor("card", scheme),
        },
      ]}
    >
      <View style={styles.head}>
        <Text variant="caption" weight="700" tone="textSecondary" style={styles.name} numberOfLines={2}>
          {name}
        </Text>
        {saving ? (
          <View style={[styles.pill, { backgroundColor: color("accent") }]}>
            <Text variant="caption" weight="800" tone="onAccent" numeric numberOfLines={1}>
              {saving}
            </Text>
          </View>
        ) : null}
      </View>
      <Text variant="title2" weight="800" numeric numberOfLines={1} adjustsFontSizeToFit>
        {price}
      </Text>
      <Text variant="caption" tone="textSecondary" numeric>
        {detail}
      </Text>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  card: { flexGrow: 1, flexBasis: "45%", borderRadius: radius.md, borderWidth: 2, padding: space.md, gap: 2 },
  head: { minHeight: 24, flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: space.xs },
  name: { flexGrow: 1, flexShrink: 1 },
  pill: { paddingHorizontal: space.sm, paddingVertical: 2, borderRadius: radius.full },
});
