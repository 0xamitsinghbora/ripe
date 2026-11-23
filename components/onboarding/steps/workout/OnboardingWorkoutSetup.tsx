import React from "react";
import { StyleSheet, View } from "react-native";
import {
  CalendarDaysIcon,
  DumbbellIcon,
  FlameIcon,
  ZapIcon,
} from "lucide-react-native";
import Select, { SelectOption } from "@/components/ui/Select";
import { useOnboardingContext } from "@/context/OnboardingContext";
import { useTranslation } from "@/lib/i18n";
import OnboardingStep from "../../OnboardingStep";

const frequencyOptions: SelectOption[] = [
  {
    name: "0-2",
    label: "low",
    description: "lowDesc",
    Icon: CalendarDaysIcon,
  },
  {
    name: "3-5",
    label: "mid",
    description: "midDesc",
    Icon: CalendarDaysIcon,
  },
  {
    name: "6+",
    label: "high",
    description: "highDesc",
    Icon: CalendarDaysIcon,
  },
];

const focusOptions: SelectOption[] = [
  {
    name: "hypertrophy",
    label: "hypertrophy",
    description: "hypertrophyDesc",
    Icon: DumbbellIcon,
  },
  {
    name: "strength",
    label: "strength",
    description: "strengthDesc",
    Icon: ZapIcon,
  },
  {
    name: "fitness",
    label: "fitness",
    description: "fitnessDesc",
    Icon: FlameIcon,
  },
];

export default function OnboardingWorkoutFrequency() {
  const { data, setData } = useOnboardingContext();
  const { t } = useTranslation();

  const selectedFrequency = data.weeklyWorkouts ?? "3-5";

  const handleSelectOption = (name: string) => {
    if (name === "0-2" || name === "3-5" || name === "6+") {
      setData((prev) => ({ ...prev, weeklyWorkouts: name }));
    }
  };

  return (
    <OnboardingStep title={t("trainFreq.title")}>
      <View style={styles.container}>
        <Select
          options={frequencyOptions.map((o) => ({
            ...o,
            label: t(`trainFreq.${o.label}`),
            description: o.description && t(`trainFreq.${o.description}`),
          }))}
          selectedOptions={[selectedFrequency]}
          onSelectOption={handleSelectOption}
          animated
          animationDelay={100}
        />
      </View>
    </OnboardingStep>
  );
}

export function OnboardingWorkoutFocus() {
  const { data, setData } = useOnboardingContext();
  const { t } = useTranslation();

  const selectedFocus = data.trainingFocus ?? "hypertrophy";

  const handleSelectOption = (name: string) => {
    if (name === "hypertrophy" || name === "strength" || name === "fitness") {
      setData((prev) => ({ ...prev, trainingFocus: name }));
    }
  };

  return (
    <OnboardingStep title={t("trainFocus.title")}>
      <View style={styles.container}>
        <Select
          options={focusOptions.map((o) => ({
            ...o,
            label: t(`trainFocus.${o.label}`),
            description: o.description && t(`trainFocus.${o.description}`),
          }))}
          selectedOptions={[selectedFocus]}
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
