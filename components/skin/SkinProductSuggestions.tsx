import { StyleSheet, View } from "react-native";
import Chip from "@/components/ui/Chip";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import { space } from "@/lib/ui/tokens";
import type { SkinBudgetTier, SkinProductSpec } from "@/shared/skin/productSpecs";

type Props = {
  specs: readonly SkinProductSpec[];
  budgetTier: SkinBudgetTier;
  onChangeBudget: (tier: SkinBudgetTier) => void;
};

const BUDGET_OPTIONS: readonly { tier: SkinBudgetTier; label: string }[] = [
  { tier: "budget", label: "Budget" },
  { tier: "mid", label: "Mid" },
  { tier: "premium", label: "Premium" },
];

/**
 * Displays step-level ingredient specs, texture guidance, and INR/global budget
 * hints for v1 (no sponsored or branded rankings).
 */
export default function SkinProductSuggestions({ specs, budgetTier, onChangeBudget }: Props) {
  return (
    <View style={styles.stack}>
      <View style={styles.header}>
        <View style={styles.headerCopy}>
          <Text variant="headline" weight="700">
            What to look for
          </Text>
          <Text variant="caption" tone="textSecondary">
            Ingredient guides by step — match any gentle product in your budget.
          </Text>
        </View>
        <View style={styles.chips}>
          {BUDGET_OPTIONS.map((option) => (
            <Chip
              key={option.tier}
              compact
              label={option.label}
              selected={budgetTier === option.tier}
              accessibilityRole="radio"
              onPress={() => {
                onChangeBudget(option.tier);
              }}
            />
          ))}
        </View>
      </View>

      {specs.map((spec) => (
        <Surface key={spec.stepKind} padding="md" style={styles.card}>
          <View style={styles.cardTop}>
            <Text variant="subhead" weight="700">
              {spec.title}
            </Text>
            <Text variant="caption" weight="600" tone="textSecondary" numeric>
              {spec.budgetHint[budgetTier]}
            </Text>
          </View>
          <Text variant="caption" tone="textSecondary">
            Texture: {spec.texture}
          </Text>
          <View style={styles.group}>
            <Text variant="caption" weight="700" tone="text">
              Look for
            </Text>
            <Text variant="caption" tone="textSecondary">
              {spec.lookFor.join(" · ")}
            </Text>
          </View>
          <View style={styles.group}>
            <Text variant="caption" weight="700" tone="text">
              Skip if possible
            </Text>
            <Text variant="caption" tone="textSecondary">
              {spec.avoid.join(" · ")}
            </Text>
          </View>
        </Surface>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: space.md },
  header: { gap: space.sm },
  headerCopy: { gap: 2 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: space.xs },
  card: { gap: space.xs },
  cardTop: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
    gap: space.md,
  },
  group: { gap: 2, marginTop: space.xs },
});
