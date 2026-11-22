import React from "react";
import { StyleSheet, View } from "react-native";
import {
  CheckIcon,
  ShieldAlertIcon,
  WheatIcon,
} from "lucide-react-native";
import Select, { SelectOption } from "@/components/ui/Select";
import { useOnboardingContext } from "@/context/OnboardingContext";
import OnboardingStep from "../../OnboardingStep";

const allergyOptions: SelectOption[] = [
  {
    name: "none",
    label: "No Allergies",
    description: "No known food allergies or intolerances.",
    Icon: CheckIcon,
  },
  {
    name: "lactose",
    label: "Lactose / Dairy",
    description: "No milk, cheese, yogurt, whey, butter, or paneer.",
    Icon: ShieldAlertIcon,
  },
  {
    name: "gluten",
    label: "Gluten / Wheat",
    description: "No wheat, barley, rye, or traditional flour products.",
    Icon: WheatIcon,
  },
  {
    name: "nuts",
    label: "Peanuts & Tree Nuts",
    description: "No peanuts, almonds, walnuts, cashews, or nut butters.",
    Icon: ShieldAlertIcon,
  },
  {
    name: "shellfish",
    label: "Shellfish & Seafood",
    description: "No shrimp, crab, lobster, fish, or mollusks.",
    Icon: ShieldAlertIcon,
  },
  {
    name: "eggs",
    label: "Eggs",
    description: "No whole eggs, egg whites, or egg-based ingredients.",
    Icon: ShieldAlertIcon,
  },
  {
    name: "soy",
    label: "Soy & Soybeans",
    description: "No tofu, edamame, soy milk, or soy sauce.",
    Icon: ShieldAlertIcon,
  },
];

export default function OnboardingAllergies() {
  const { data, setData } = useOnboardingContext();

  const selectedAllergies =
    data.allergies && data.allergies.length > 0 ? data.allergies : ["none"];

  const handleSelectOption = (name: string) => {
    if (name === "none") {
      setData((prev) => ({ ...prev, allergies: ["none"] }));
      return;
    }

    setData((prev) => {
      const current = prev.allergies ?? ["none"];
      const withoutNone = current.filter((item) => item !== "none");
      if (withoutNone.includes(name)) {
        const next = withoutNone.filter((item) => item !== name);
        return {
          ...prev,
          allergies: next.length > 0 ? next : ["none"],
        };
      }
      return {
        ...prev,
        allergies: [...withoutNone, name],
      };
    });
  };

  return (
    <OnboardingStep title="Any food allergies or intolerances?">
      <View style={styles.container}>
        <Select
          options={allergyOptions}
          selectedOptions={selectedAllergies}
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
