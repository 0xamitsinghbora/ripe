import React from "react";
import { StyleSheet, View } from "react-native";
import {
  CircleDollarSignIcon,
  SparklesIcon,
  WalletIcon,
} from "lucide-react-native";
import Select, { SelectOption } from "@/components/ui/Select";
import { useOnboardingContext } from "@/context/OnboardingContext";
import { getLocalizedBudgetOptions } from "@/lib/units/localization";
import OnboardingStep from "../../OnboardingStep";

const localizedBudgets = getLocalizedBudgetOptions();

const budgetOptions: SelectOption[] = localizedBudgets.map((b) => ({
  name: b.id,
  label: `${b.label} (${b.amountFormatted})`,
  description: `${b.dailyRateFormatted} • ${b.description}`,
  Icon:
    b.id === "budget"
      ? WalletIcon
      : b.id === "moderate"
      ? CircleDollarSignIcon
      : SparklesIcon,
}));

export default function OnboardingBudget() {
  const { data, setData } = useOnboardingContext();

  const selectedOption = data.monthlyBudget ?? "moderate";

  const handleSelectOption = (name: string) => {
    setData((prev) => ({ ...prev, monthlyBudget: name }));
  };

  return (
    <OnboardingStep title="What's your monthly grocery budget?">
      <View style={styles.container}>
        <Select
          options={budgetOptions}
          selectedOptions={[selectedOption]}
          onSelectOption={handleSelectOption}
          animated
          animationDelay={100}
        />
      </View>
    </OnboardingStep>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 16,
  },
});
