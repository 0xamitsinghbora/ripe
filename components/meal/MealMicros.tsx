import { StyleSheet, View } from "react-native";
import MealSummaryCard from "./MealSummaryCard";
import MealSummaryCardBig from "./MealSummaryCardBig";
import FiberIcon from "../icons/micros/FiberIcon";
import SugarIcon from "../icons/micros/SugarIcon";
import SodiumIcon from "../icons/micros/SodiumIcon";
import HealthIcon from "../icons/micros/HealthIcon";
import { Link } from "expo-router";
import { MicrosType } from "@/lib/db/types";
import useLegacyColor from "@/lib/ui/useLegacyColor";
import { useTranslation } from "@/lib/i18n";

type SourceType =
  | { source: "meal"; id?: string }
  | { source: "mealItem"; id?: string };

type Props = {
  loading: boolean;
  micros?: MicrosType;
} & SourceType;

export default function MealMicros({ source, id, loading, micros }: Props) {
  const { t } = useTranslation();
  const getColor = useLegacyColor();
  const displayMicros = [
    {
      label: t("nutrition.fiber"),
      color: getColor("fiber"),
      Icon: FiberIcon,
      value: micros?.fiber ?? 0,
      unit: "g",
    },
    {
      label: t("nutrition.sugar"),
      color: getColor("sugar"),
      Icon: SugarIcon,
      value: micros?.sugar ?? 0,
      unit: "g",
    },
    {
      label: t("nutrition.sodium"),
      color: getColor("sodium"),
      Icon: SodiumIcon,
      value: (micros?.sodium ?? 0) * 1000,
      unit: "mg",
    },
  ];

  return (
    <View style={styles.container}>
      <Link
        href={
          source === "meal"
            ? {
                pathname: "/app/(meal)/mealNutrients",
                params: { mealId: id },
              }
            : {
                pathname: "/app/(mealItem)/mealItemNutrients",
                params: { mealItemId: id },
              }
        }
        asChild
      >
        <MealSummaryCardBig
          item={{
            label: t("nutrition.quality"),
            Icon: HealthIcon,
            color: getColor("health"),
            value: Math.round(micros?.score ?? 0),
            unit: "",
          }}
          loading={loading}
        />
      </Link>
      <View style={styles.macrosContainer}>
        {displayMicros.map((macro, index) => (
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
