import Select, { type SelectOption } from "@/components/ui/Select";
import Text from "@/components/ui/Text";
import { useOnboardingContext } from "@/context/OnboardingContext";
import { LIFESTYLE_CONDITIONS, SAFETY_CONDITIONS, type LifestyleCondition, type ProfileData, type SafetyCondition } from "@/lib/db/types";
import { useTranslation } from "@/lib/i18n";
import { space } from "@/lib/ui/tokens";
import { ActivityIcon, BabyIcon, CalendarOffIcon, CheckIcon, DropletIcon, HeartIcon, HeartPulseIcon, MilkIcon, StethoscopeIcon } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import OnboardingStep from "../../OnboardingStep";
import { useAdvanceAfterPick } from "../../OnboardingAdvance";

const NONE = "none";

/** With any condition the goal screen is skipped, so the plan is set here: steady weight. */
function steadyPlan(weight: number | undefined): Partial<ProfileData> {
  return {
    goal: "maintain",
    targetWeight: weight,
    targetBodyFat: undefined,
    targetMuscle: undefined,
    bodyGoal: undefined,
    goalOption: undefined,
    goalBodyFat: undefined,
    goalExtraMuscle: undefined,
    weightChangeRate: 0,
    phases: [],
    look: undefined,
    energyFactor: undefined,
  };
}

/**
 * People for whom changing weight could do harm get steady calories instead.
 * As many conditions as apply (ISS-010); "None of these" clears them and moves on.
 */
export default function OnboardingSafety() {
  const { data, setData } = useOnboardingContext();
  const { t } = useTranslation();
  const advance = useAdvanceAfterPick();

  // "None of these" first: it's most people's answer, and at the end it sat
  // below the fold on a 1080x2400 phone once the two women-only rows were
  // added (ISS-011).
  const options: (SelectOption & { name: SafetyCondition | typeof NONE })[] = [
    { name: NONE, label: t("safety.none"), Icon: CheckIcon },
    ...(data.sex === "female"
      ? [
          { name: "pregnant" as const, label: t("safety.pregnant"), Icon: BabyIcon },
          { name: "breastfeeding" as const, label: t("safety.breastfeeding"), Icon: MilkIcon },
          {
            name: "missed_periods" as const,
            label: t("safety.missedPeriods"),
            description: t("safety.missedPeriodsDesc"),
            Icon: CalendarOffIcon,
          },
        ]
      : []),
    { name: "eating_disorder", label: t("safety.eatingDisorder"), Icon: HeartIcon },
    {
      name: "kidney_disease",
      label: t("safety.kidneyDisease"),
      description: t("safety.kidneyDiseaseDesc"),
      Icon: HeartPulseIcon,
    },
    {
      name: "diabetes_medication",
      label: t("safety.diabetesMedication"),
      description: t("safety.diabetesMedicationDesc"),
      Icon: DropletIcon,
    },
    {
      name: "medical_care",
      label: t("safety.medicalCare"),
      description: t("safety.medicalCareDesc"),
      Icon: StethoscopeIcon,
    },
  ];
  const shown = new Set(options.map((o) => o.name));
  const conditions = (data.safety ?? []).filter((c) => shown.has(c));
  const selected = data.safety === undefined ? [] : conditions.length === 0 ? [NONE] : conditions;

  const lifestyleOptions: (SelectOption & { name: LifestyleCondition })[] = [
    ...(data.sex === "female"
      ? [{ name: "pcos" as const, label: t("safety.pcos"), description: t("safety.pcosDesc"), Icon: ActivityIcon }]
      : []),
    {
      name: "hypothyroidism",
      label: t("safety.hypothyroidism"),
      description: t("safety.hypothyroidismDesc"),
      Icon: HeartPulseIcon,
    },
    {
      name: "prediabetes",
      label: t("safety.prediabetes"),
      description: t("safety.prediabetesDesc"),
      Icon: DropletIcon,
    },
  ];
  const shownLifestyle = new Set(lifestyleOptions.map((o) => o.name));
  const selectedLifestyle = (data.lifestyleConditions ?? []).filter((c) => shownLifestyle.has(c));

  const select = (name: string) => {
    if (name === NONE) {
      setData((prev) => ({ ...prev, safety: [] }));
      if ((data.lifestyleConditions?.length ?? 0) === 0) advance();
      return;
    }
    const condition = SAFETY_CONDITIONS.find((c) => c === name);
    if (!condition) return;
    setData((prev) => {
      const current = prev.safety ?? [];
      const toggled = current.includes(condition) ? current.filter((c) => c !== condition) : [...current, condition];
      // Kept in list order so the saved answers don't depend on tap order.
      const safety = SAFETY_CONDITIONS.filter((c) => toggled.includes(c));
      // Unticking the last one leaves the question unanswered unless a lifestyle condition is selected.
      if (safety.length === 0) {
        return (prev.lifestyleConditions?.length ?? 0) > 0
          ? { ...prev, safety: [] }
          : { ...prev, safety: undefined };
      }
      return { ...prev, safety, ...steadyPlan(prev.weight) };
    });
  };

  const selectLifestyle = (name: string) => {
    const cond = LIFESTYLE_CONDITIONS.find((c) => c === name);
    if (!cond) return;
    setData((prev) => {
      const current = prev.lifestyleConditions ?? [];
      const toggled = current.includes(cond) ? current.filter((c) => c !== cond) : [...current, cond];
      const next = LIFESTYLE_CONDITIONS.filter((c) => toggled.includes(c));
      return {
        ...prev,
        // Keep hard safety explicitly empty (`[]`) when only lifestyle conditions apply so goal planning proceeds (ISS-091).
        safety: prev.safety ?? [],
        lifestyleConditions: next,
      };
    });
  };

  return (
    <OnboardingStep title={t("safety.title")} description={t("safety.description")} inputLow>
      <View style={styles.sections}>
        <Select
          options={options}
          selectedOptions={selected}
          onSelectOption={select}
          multiple
          animated
          animationDelay={100}
        />
        <View style={styles.lifestyleSection}>
          <Text variant="headline">{t("safety.lifestyleTitle")}</Text>
          <Text variant="subhead" tone="textSecondary">
            {t("safety.lifestyleDesc")}
          </Text>
          <Select
            options={lifestyleOptions}
            selectedOptions={selectedLifestyle}
            onSelectOption={selectLifestyle}
            multiple
          />
          {selectedLifestyle.length > 0 && conditions.length === 0 && (
            <Text variant="subhead" tone="textSecondary">
              {t("safety.lifestyleDisclaimer")}
            </Text>
          )}
        </View>
      </View>
    </OnboardingStep>
  );
}

const styles = StyleSheet.create({
  sections: {
    gap: space.xl,
  },
  lifestyleSection: {
    gap: space.sm,
  },
});
