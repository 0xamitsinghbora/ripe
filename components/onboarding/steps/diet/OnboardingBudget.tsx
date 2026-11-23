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
import { useTranslation } from "@/lib/i18n";
import OnboardingStep from "../../OnboardingStep";

const buildBudgetOptions = (): SelectOption[] => getLocalizedBudgetOptions().map((b) => ({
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
  const { t } = useTranslation();
  // Built each render so labels follow the active language.
  const budgetOptions = buildBudgetOptions();

  const selectedOption = data.monthlyBudget ?? "moderate";

  const handleSelectOption = (name: string) => {
    setData((prev) => ({ ...prev, monthlyBudget: name }));
  };

  return (
    <OnboardingStep title={t("budgetTier.title")}>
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
