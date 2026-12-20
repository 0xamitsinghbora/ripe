import { StyleSheet, View } from "react-native";
import Button from "@/components/ui/Button";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import { budgetLadder } from "@/lib/mealPlan/planSetup";
import useBudgetCheck from "@/lib/mealPlan/useBudgetCheck";
import type { PlanSetup } from "@/lib/mealPlan/usePlanSetup";
import { space } from "@/lib/ui/tokens";
import { DAYS_PER_MONTH, formatMoneyWhole } from "@/shared/math";

/** Shown only when the budget can't reach the protein: raise one or lower the other. */
export default function BudgetAdvice({ setup }: { setup: PlanSetup }) {
  const { answers, change, currencySymbol, request } = setup;
  const problem = useBudgetCheck(request);
  const money = (amount: number) => formatMoneyWhole(currencySymbol, amount);

  if (problem?.dailyBudget === undefined) {
    if (answers.protein === undefined) return null;
    return (
      <Surface style={styles.card}>
        <Text weight="700">{`Protein set to ${answers.protein} g a day`}</Text>
        <Text variant="subhead" tone="textSecondary">
          The calories stay the same; carbs make up the difference.
        </Text>
        <Button
          size="sm"
          variant="secondary"
          style={styles.left}
          onPress={() => {
            change({ protein: undefined });
          }}
        >
          Undo
        </Button>
      </Surface>
    );
  }

  const canLower = problem.achievableProteinAtBudgetG < problem.targetProteinG;
  // The first step is the budget as it is, so it isn't offered.
  const raises = budgetLadder(problem.dailyBudget, problem.minimumDailyBudget).slice(1);
  return (
    <Surface style={styles.card}>
      <Text weight="700">{`${problem.targetProteinG} g of protein needs a bit more`}</Text>
      <Text variant="subhead" tone="textSecondary">
        {`It costs about ${money(problem.minimumDailyBudget * DAYS_PER_MONTH)} a month. ${canLower ? "Raise the budget, or aim for less protein." : "Raise the budget to reach it."}`}
      </Text>
      <View style={styles.row}>
        {raises.map((amount) => (
          <Button
            key={amount}
            size="sm"
            variant="secondary"
            accessibilityLabel={`Set the budget to ${money(amount)} a month`}
            onPress={() => {
              change({ budget: "own", ownBudget: String(amount) });
            }}
          >
            {money(amount)}
          </Button>
        ))}
        {canLower ? (
          <Button
            size="sm"
            variant="secondary"
            onPress={() => {
              change({ protein: problem.achievableProteinAtBudgetG });
            }}
          >
            {`${problem.achievableProteinAtBudgetG} g protein`}
          </Button>
        ) : null}
        {answers.protein === undefined ? null : (
          <Button
            size="sm"
            variant="secondary"
            onPress={() => {
              change({ protein: undefined });
            }}
          >
            Undo lower protein
          </Button>
        )}
      </View>
    </Surface>
  );
}

const styles = StyleSheet.create({
  card: { gap: space.sm, marginTop: space.md },
  row: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  left: { alignSelf: "flex-start" },
});
