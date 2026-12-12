import { type Href, useRouter } from "expo-router";
import { type LucideProps } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import useColors from "@/lib/ui/useColors";
import { space } from "@/lib/ui/tokens";
import { type ComponentType } from "react";
import FatIcon from "../icons/macros/FatIcon";
import CarbIcon from "../icons/macros/CarbIcon";
import ProteinIcon from "../icons/macros/ProteinIcon";
import CalorieIcon from "../icons/macros/CalorieIcon";
import { useProfile } from "@/lib/db/hooks";
import HomeSummaryCard from "./HomeSummaryCard";
import HomeSummaryCardBig from "./HomeSummaryCardBig";
import { MacrosType } from "@/lib/db/types";
import useProgress from "@/lib/hooks/reanimated/useProgress";
import { useTranslation } from "@/lib/i18n";

type Macro = {
  name: string;
  value: number;
  target: number;
  Icon: ComponentType<LucideProps>;
  color: string;
  unit?: string;
};

type Props = {
  totalMacros: MacrosType;
  /** Defaults to the profile's daily targets. */
  targets?: MacrosType;
  /** `left` (default): what remains of each target. `total`: value against target. */
  mode?: "left" | "total";
};

/**
 * How far a planned day may sit over its targets and still read as on target:
 * the meal engine's own tolerance (calories ±5%, carbs and fat ±12%).
 */
const PLAN_SLACK = { calories: 0.05, macros: 0.12 } as const;

export default function HomeMacroSummary({ totalMacros, targets: targetsOverride, mode = "left" }: Props) {
  const { t } = useTranslation();
  const router = useRouter();
  const profile = useProfile();
  const targets = targetsOverride ?? profile.targets;
  const { color } = useColors();

  const progress = useProgress();

  const macros: (Macro & { onPress?: () => void })[] = [
    {
      name: t("nutrition.protein"),
      value: totalMacros.protein,
      target: targets.protein,
      Icon: ProteinIcon,
      color: color("protein"),
      unit: "g",
      onPress: mode === "left" ? () => { router.push("/app/(home)/protein" as Href); } : undefined,
    },
    {
      name: t("nutrition.carbs"),
      value: totalMacros.carbs,
      target: targets.carbs,
      Icon: CarbIcon,
      color: color("carbs"),
      unit: "g",
    },
    {
      name: t("nutrition.fat"),
      value: totalMacros.fat,
      target: targets.fat,
      Icon: FatIcon,
      color: color("fat"),
      unit: "g",
    },
  ];

  return (
    <View style={styles.container}>
      <HomeSummaryCardBig
        item={{
          name: t("nutrition.calories"),
          value: totalMacros.calories,
          target: targets.calories,
          Icon: CalorieIcon,
          color: color("text"),
        }}
        progress={progress}
        mode={mode}
        onPress={mode === "left" ? () => { router.push("/app/(home)/calories" as Href); } : undefined}
        // A plan (total mode) isn't red for being a few kcal over; food eaten is.
        overSlack={mode === "total" ? PLAN_SLACK.calories : 0}
      />
      <View style={styles.cardsContainer}>
        {macros.map((macro) => (
          <HomeSummaryCard
            key={`macro-summary-${macro.name}`}
            item={macro}
            progress={progress}
            mode={mode}
            onPress={macro.onPress}
            overSlack={mode === "total" ? PLAN_SLACK.macros : 0}
          />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: space.md,
    flex: 1,
    paddingHorizontal: space.lg,
  },
  cardsContainer: {
    flexDirection: "row",
    gap: space.sm,
  },
});
