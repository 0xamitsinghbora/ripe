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
import OnboardingStep from "../../OnboardingStep";

const frequencyOptions: SelectOption[] = [
  {
    name: "0-2",
    label: "1 - 2 Days / Week",
    description: "Full body workouts or light routine",
    Icon: CalendarDaysIcon,
  },
  {
    name: "3-5",
    label: "3 - 4 Days / Week",
    description: "Balanced routine (Push/Pull/Legs or Upper/Lower)",
    Icon: CalendarDaysIcon,
  },
  {
    name: "6+",
    label: "5+ Days / Week",
    description: "Dedicated athlete split & high volume",
    Icon: CalendarDaysIcon,
  },
];

const focusOptions: SelectOption[] = [
  {
    name: "hypertrophy",
    label: "Muscle Building",
    description: "Hypertrophy, aesthetics, and progressive volume",
    Icon: DumbbellIcon,
  },
  {
    name: "strength",
    label: "Strength & Power",
    description: "Heavy compound lifts and maximum strength",
    Icon: ZapIcon,
  },
  {
    name: "fitness",
    label: "General Fitness",
    description: "Conditioning, endurance, and overall joint health",
    Icon: FlameIcon,
  },
];

export default function OnboardingWorkoutFrequency() {
  const { data, setData } = useOnboardingContext();

  const selectedFrequency = data.weeklyWorkouts ?? "3-5";

  const handleSelectOption = (name: string) => {
    if (name === "0-2" || name === "3-5" || name === "6+") {
      setData((prev) => ({ ...prev, weeklyWorkouts: name }));
    }
  };

  return (
    <OnboardingStep title="How many days per week can you train?">
      <View style={styles.container}>
        <Select
          options={frequencyOptions}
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

  const selectedFocus = data.trainingFocus ?? "hypertrophy";

  const handleSelectOption = (name: string) => {
    if (name === "hypertrophy" || name === "strength" || name === "fitness") {
      setData((prev) => ({ ...prev, trainingFocus: name }));
    }
  };

  return (
    <OnboardingStep title="What's your primary training focus?">
      <View style={styles.container}>
        <Select
          options={focusOptions}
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
