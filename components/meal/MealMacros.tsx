import { StyleSheet, View } from "react-native";
import { FlameIcon } from "lucide-react-native";
import CarbIcon from "../icons/macros/CarbIcon";
import ProteinIcon from "../icons/macros/ProteinIcon";
import FatIcon from "../icons/macros/FatIcon";
import MealSummaryCard from "./MealSummaryCard";
import MealSummaryCardBig from "./MealSummaryCardBig";
import { MacrosType } from "@/lib/db/types";
import { gutter, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { useTranslation } from "@/lib/i18n";

type Props = {
  loading: boolean;
  macros?: MacrosType;
};

export default function MealMacros({ loading, macros }: Props) {
  const { t } = useTranslation();
  const { color } = useColors();
  const displayMacros = [
    {
      label: t("nutrition.carbs"),
      color: color("carbs"),
      Icon: CarbIcon,
      value: Math.round(macros?.carbs ?? 0),
      unit: "g",
    },
    {
      label: t("nutrition.protein"),
      color: color("protein"),
      Icon: ProteinIcon,
      value: Math.round(macros?.protein ?? 0),
      unit: "g",
    },
    {
      label: t("nutrition.fat"),
      color: color("fat"),
      Icon: FatIcon,
      value: Math.round(macros?.fat ?? 0),
      unit: "g",
    },
  ];

  return (
    <View style={styles.container}>
      <MealSummaryCardBig
        item={{
          label: t("nutrition.calories"),
          Icon: FlameIcon,
          color: color("text"),
          value: Math.round(macros?.calories ?? 0),
          unit: "kcal",
        }}
        loading={loading}
      />
      <View style={styles.macrosContainer}>
        {displayMacros.map((macro, index) => (
          <MealSummaryCard
            key={`macro-${macro.label}-${index}`}
            item={macro}
            loading={loading}
          />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    gap: space.sm,
    paddingHorizontal: gutter,
  },
  macrosContainer: {
    flexDirection: "row",
    gap: space.sm,
  },
});
