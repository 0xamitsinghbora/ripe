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
};

export default function HomeMacroSummary({ totalMacros }: Props) {
  const { targets } = useProfile();
  const { color } = useColors();

  const progress = useProgress();

  const macros: Macro[] = [
    {
      name: "Protein",
      value: totalMacros.protein,
      target: targets.protein,
      Icon: ProteinIcon,
      color: color("protein"),
      unit: "g",
    },
    {
      name: "Carbs",
      value: totalMacros.carbs,
      target: targets.carbs,
      Icon: CarbIcon,
      color: color("carbs"),
      unit: "g",
    },
    {
      name: "Fat",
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
          name: "Calories",
          value: totalMacros.calories,
          target: targets.calories,
          Icon: CalorieIcon,
          color: color("text"),
        }}
        progress={progress}
        mode="left"
      />
      <View style={styles.cardsContainer}>
        {macros.map((macro) => (
          <HomeSummaryCard
            key={`macro-summary-${macro.name}`}
            item={macro}
            progress={progress}
            mode="left"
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
