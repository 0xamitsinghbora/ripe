import { StyleSheet, View } from "react-native";
import { FlameIcon } from "lucide-react-native";
import CarbIcon from "../icons/macros/CarbIcon";
import ProteinIcon from "../icons/macros/ProteinIcon";
import FatIcon from "../icons/macros/FatIcon";
import MealSummaryCard from "./MealSummaryCard";
import MealSummaryCardBig from "./MealSummaryCardBig";
import { MacrosType } from "@/lib/db/types";
import useLegacyColor from "@/lib/ui/useLegacyColor";
import { useTranslation } from "@/lib/i18n";

type Props = {
  loading: boolean;
  macros?: MacrosType;
};

export default function MealMacros({ loading, macros }: Props) {
  const { t } = useTranslation();
  const getColor = useLegacyColor();
  const displayMacros = [
    {
      label: t("nutrition.carbs"),
      color: getColor("carb"),
      Icon: CarbIcon,
      value: Math.round(macros?.carbs ?? 0),
      unit: "g",
    },
    {
      label: t("nutrition.protein"),
      color: getColor("protein"),
      Icon: ProteinIcon,
      value: Math.round(macros?.protein ?? 0),
      unit: "g",
    },
    {
      label: t("nutrition.fat"),
      color: getColor("fat"),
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
          color: getColor("calorie"),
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
    gap: 6,
    paddingHorizontal: 16,
  },
  macrosContainer: {
    flexDirection: "row",
    gap: 6,
  },
});
