import React from "react";
import { StyleSheet, View } from "react-native";
import {
  CheckIcon,
  ShieldAlertIcon,
  WheatIcon,
} from "lucide-react-native";
import Select, { SelectOption } from "@/components/ui/Select";
import { useOnboardingContext } from "@/context/OnboardingContext";
import { useTranslation } from "@/lib/i18n";
import OnboardingStep from "../../OnboardingStep";

const allergyOptions: SelectOption[] = [
  {
    name: "none",
    label: "none",
    description: "noneDesc",
    Icon: CheckIcon,
  },
  {
    name: "lactose",
    label: "lactose",
    description: "lactoseDesc",
    Icon: ShieldAlertIcon,
  },
  {
    name: "gluten",
    label: "gluten",
    description: "glutenDesc",
    Icon: WheatIcon,
  },
  {
    name: "nuts",
    label: "nuts",
    description: "nutsDesc",
    Icon: ShieldAlertIcon,
  },
  {
    name: "shellfish",
    label: "shellfish",
    description: "shellfishDesc",
    Icon: ShieldAlertIcon,
  },
  {
    name: "eggs",
    label: "eggs",
    description: "eggsDesc",
    Icon: ShieldAlertIcon,
  },
  {
    name: "soy",
    label: "soy",
    description: "soyDesc",
    Icon: ShieldAlertIcon,
  },
];

export default function OnboardingAllergies() {
  const { data, setData } = useOnboardingContext();

  const { t } = useTranslation();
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
    <OnboardingStep title={t("allergy.title")}>
      <View style={styles.container}>
        <Select
          options={allergyOptions.map((o) => ({
            ...o,
            label: t(`allergy.${o.label}`),
            description: o.description && t(`allergy.${o.description}`),
          }))}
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
