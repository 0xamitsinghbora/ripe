import { StyleSheet, View } from "react-native";
import MealSummaryCard from "./MealSummaryCard";
import { CandyIcon, HeartPulseIcon, SproutIcon, WavesIcon } from "lucide-react-native";
import { Link } from "expo-router";
import { Micros } from "@/shared/domain";
import { gutter, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";

type SourceType =
  | { source: "meal"; id?: string }
  | { source: "mealItem"; id?: string };

type Props = {
  loading: boolean;
  micros?: Micros;
} & SourceType;

export default function MealMicros({ source, id, loading, micros }: Props) {
  const { color } = useColors();
  const displayMicros = [
    {
      label: "Fiber",
      color: color("success"),
      Icon: SproutIcon,
      value: micros?.fiber ?? 0,
      unit: "g",
    },
    {
      label: "Sugar",
      color: color("warning"),
      Icon: CandyIcon,
      value: micros?.sugar ?? 0,
      unit: "g",
    },
    {
      label: "Sodium",
      color: color("textSecondary"),
      Icon: WavesIcon,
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
        <MealSummaryCard
          variant="hero"
          item={{
            label: "Quality",
            Icon: HeartPulseIcon,
            color: color("success"),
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
    gap: space.sm,
    paddingHorizontal: gutter,
  },
  macrosContainer: {
    flexDirection: "row",
    gap: space.sm,
  },
});
