import PressableScale from "@/components/ui/PressableScale";
import Text from "@/components/ui/Text";
import { useOnboardingContext } from "@/context/OnboardingContext";
import { getCurrentTrouser } from "@/lib/body/assessBody";
import { useTranslation } from "@/lib/i18n";
import { radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { StyleSheet, View } from "react-native";
import OnboardingStep from "../../OnboardingStep";

/** Trouser sizes people actually buy, inches. */
const SIZES = {
  male: [26, 28, 30, 32, 34, 36, 38, 40, 42, 44],
  female: [24, 26, 28, 30, 32, 34, 36, 38, 40, 42],
};

/**
 * Trouser waist size, from memory. It tells fat from muscle where height and
 * weight can't, and needs no tape. Optional: Next without a tap skips it.
 */
export default function OnboardingWaist() {
  const { data, setData } = useOnboardingContext();
  const { t } = useTranslation();
  const { color } = useColors();
  const selected = getCurrentTrouser(data);
  const sizes = SIZES[data.sex ?? "male"];

  return (
    <OnboardingStep title={t("onboarding.waist.title")} description={t("onboarding.waist.description")}>
      <View style={styles.grid} accessibilityRole="radiogroup">
        {sizes.map((size) => {
          const isSelected = size === selected;
          return (
            <PressableScale
              key={size}
              feedback="selection"
              onPress={() => {
                // Tapping the chosen size again takes it back.
                setData((prev) => ({
                  ...prev,
                  trouser: isSelected ? undefined : { size, weight: prev.weight },
                }));
              }}
              accessibilityRole="radio"
              accessibilityState={{ checked: isSelected }}
              accessibilityLabel={t("onboarding.waist.size", { size })}
              style={[
                styles.chip,
                {
                  backgroundColor: isSelected ? color("accent") : color("fill"),
                },
              ]}
            >
              <Text
                variant="headline"
                numeric
                tone={isSelected ? "onAccent" : undefined}
                style={styles.centered}
              >
                {size}
              </Text>
            </PressableScale>
          );
        })}
      </View>
      <Text variant="subhead" tone="textSecondary" style={styles.note}>
        {t("onboarding.waist.skip")}
      </Text>
    </OnboardingStep>
  );
}

const styles = StyleSheet.create({
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    rowGap: space.md,
  },
  chip: {
    width: "18%",
    paddingVertical: space.md,
    borderRadius: radius.lg,
  },
  centered: {
    textAlign: "center",
  },
  note: {
    marginTop: space.lg,
    textAlign: "center",
  },
});
