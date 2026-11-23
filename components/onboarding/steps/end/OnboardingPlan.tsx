import CircularProgress from "@/components/ui/CircularProgress";
import Description from "@/components/ui/Description";
import Title from "@/components/ui/Title";
import getColor from "@/lib/ui/getColor";
import { useMemo } from "react";
import { StyleSheet, View } from "react-native";
import AnimateableText from "react-native-animateable-text";
import { useAnimatedProps, useDerivedValue } from "react-native-reanimated";
import OnboardingStep from "../../OnboardingStep";
import macrosToKcal from "@/lib/utils/macrosToKcal";
import calcRatio from "@/lib/utils/calcRatio";
import { useOnboardingContext } from "@/context/OnboardingContext";
import PlanInfoSheet from "./PlanInfoSheet";
import useProgress from "@/lib/hooks/reanimated/useProgress";
import useThemedStyles from "@/lib/ui/useThemedStyles";
import { useTranslation } from "@/lib/i18n";
import useLegacyColor from "@/lib/ui/useLegacyColor";

type MacroCardProps = {
  name: string;
  amount: number;
  ratio: number;
  formatAmount: (amount: number) => string;
  color: string;
};

function MacroCard({
  name,
  amount,
  ratio,
  formatAmount,
  color,
}: MacroCardProps) {
  const styles = useThemedStyles(makeStyles);
  const progress = useProgress();
  const progressRatio = useDerivedValue(() => ratio * progress.value);

  const animatedProps = {
    weightText: useAnimatedProps(() => ({
      text: formatAmount(Math.round(amount * progress.value)),
    })),
  };

  return (
    <View style={styles.macroCard}>
      <Title size="16" style={styles.macroName}>
        {name}
      </Title>
      <View style={styles.macroAmountContainer}>
        <AnimateableText
          animatedProps={animatedProps.weightText}
          style={styles.macroAmountText}
        />
        <CircularProgress progress={progressRatio} color={color} />
      </View>
    </View>
  );
}

export default function OnboardingPlan() {
  const getColor = useLegacyColor();
  const styles = useThemedStyles(makeStyles);
  const { targets } = useOnboardingContext();
  const { t } = useTranslation();
  const { calories, carbs, protein, fat } = targets;

  const macros = useMemo(
    () => [
      {
        name: t("nutrition.calories"),
        amount: calories,
        ratio: 1,
        color: getColor("calorie"),
        formatAmount: (amount: number) => {
          "worklet";
          return `${Math.round(amount)}`;
        },
      },
      {
        name: t("nutrition.carbs"),
        amount: carbs,
        ratio: calcRatio(macrosToKcal({ carbs }), calories),
        color: getColor("carb"),
        formatAmount: (amount: number) => {
          "worklet";
          return `${Math.round(amount)}g`;
        },
      },
      {
        name: t("nutrition.protein"),
        amount: protein,
        ratio: calcRatio(macrosToKcal({ protein }), calories),
        color: getColor("protein"),
        formatAmount: (amount: number) => {
          "worklet";
          return `${Math.round(amount)}g`;
        },
      },
      {
        name: t("nutrition.fat"),
        amount: fat,
        ratio: calcRatio(macrosToKcal({ fat }), calories),
        color: getColor("fat"),
        formatAmount: (amount: number) => {
          "worklet";
          return `${Math.round(amount)}g`;
        },
      },
    ],
    [calories, carbs, protein, fat, getColor, t]
  );

  return (
    <OnboardingStep title={t("creatingPlan.ready")}>
      <View style={styles.container}>
        <View style={styles.recommendationsContainer}>
          <View style={styles.header}>
            <PlanInfoSheet />
            <Title size="18" style={{ marginRight: 22 }}>
              {t("creatingPlan.dailyRecommendations")}
            </Title>
            <Description size="14">
              {t("creatingPlan.changeAnytime")}
            </Description>
          </View>
          <View style={styles.macrosContainer}>
            {Array(2)
              .fill(0)
              .map((_, i) => (
                <View key={`macro-row-${i}`} style={styles.macroRow}>
                  {macros.slice(i * 2, i * 2 + 2).map((item) => (
                    <MacroCard
                      key={`macros-${item.name}-${item.amount}`}
                      {...item}
                    />
                  ))}
                </View>
              ))}
          </View>
        </View>
      </View>
    </OnboardingStep>
  );
}

const makeStyles = () =>
  StyleSheet.create({
  container: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  recommendationsContainer: {
    backgroundColor: getColor("muted"),
    width: "100%",
    padding: 20,
    borderRadius: 16,
  },
  header: {
    gap: 2,
    paddingBottom: 24,
  },
  macrosContainer: {
    gap: 12,
  },
  macroRow: {
    flexDirection: "row",
    gap: 12,
  },
  macroCard: {
    backgroundColor: getColor("background"),
    flex: 1,
    padding: 12,
    borderRadius: 12,
    gap: 6,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: getColor("secondary"),
  },
  macroName: {
    textAlign: "center",
    paddingBottom: 8,
  },
  macroAmountContainer: {
    width: "100%",
    aspectRatio: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  macroAmountText: {
    fontSize: 20,
    position: "absolute",
    fontWeight: "700",
    color: getColor("foreground"),
    includeFontPadding: false,
  },
});
