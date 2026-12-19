import { StyleSheet } from "react-native";
import { getBudgetOptions } from "@/components/mealPlan/planOptions";
import ChoiceList from "@/components/onboarding/ChoiceList";
import OnboardingStep from "@/components/onboarding/OnboardingStep";
import Choice from "@/components/ui/Choice";
import SegmentedControl from "@/components/ui/SegmentedControl";
import TextInput from "@/components/ui/TextInput";
import type { PlanSetup } from "@/lib/mealPlan/usePlanSetup";
import { space } from "@/lib/ui/tokens";
import BudgetAdvice from "./BudgetAdvice";
import SetupGroup from "@/components/plans/SetupGroup";
import StaplePriceRows from "./StaplePriceRows";

const METRO = "Metro";
const SMALLER = "Smaller city";

/** FD-05: what a month of food may cost, and what things cost nearby. */
export default function SetupBudget({ setup }: { setup: PlanSetup }) {
  const { answers, change, currencySymbol, diet } = setup;
  const isOwn = answers.budget === "own";

  return (
    <OnboardingStep title="A food budget?" description="Optional. We’ll favour cheaper protein when it matters.">
      <ChoiceList>
        {getBudgetOptions(diet).map((option) => (
          <Choice
            key={option.name}
            title={option.label}
            subtitle={option.description}
            selected={answers.budget === option.name}
            onPress={() => {
              change({ budget: option.name });
            }}
          />
        ))}
        <Choice
          title="My own amount"
          subtitle="For one person, for a month."
          selected={isOwn}
          onPress={() => {
            change({ budget: "own" });
          }}
        />
      </ChoiceList>
      {isOwn ? (
        <TextInput
          value={answers.ownBudget}
          onChangeText={(text) => {
            change({ ownBudget: text.replace(/[^\d]/g, "") });
          }}
          accessibilityLabel="Your monthly food budget"
          placeholder="5000"
          suffix={`${currencySymbol} a month`}
          keyboardType="number-pad"
          containerStyle={styles.field}
        />
      ) : null}
      <BudgetAdvice setup={setup} />
      <SetupGroup
        label="Where you live"
        hint={
          answers.cityTier === "tier1"
            ? "Bengaluru, Mumbai, Delhi NCR: food costs about 15% more."
            : "Jaipur, Indore, Lucknow and the like."
        }
      >
        <SegmentedControl
          size="md"
          options={[METRO, SMALLER]}
          selectedOption={answers.cityTier === "tier1" ? METRO : SMALLER}
          onChange={(option) => {
            change({ cityTier: option === METRO ? "tier1" : "tier2" });
          }}
        />
      </SetupGroup>
      <SetupGroup label="Typical prices near you" hint="Change any that are off.">
        <StaplePriceRows
          prices={answers.prices}
          currencySymbol={currencySymbol}
          diet={diet}
          onChange={(prices) => {
            change({ prices });
          }}
        />
      </SetupGroup>
    </OnboardingStep>
  );
}

const styles = StyleSheet.create({ field: { width: "100%", marginTop: space.sm } });
