import { StyleSheet, View } from "react-native";
import { type ComponentType } from "react";
import { type LucideProps } from "lucide-react-native";
import HomeSummaryCard from "./HomeSummaryCard";
import HomeSummaryCardBig from "./HomeSummaryCardBig";
import FiberIcon from "../icons/micros/FiberIcon";
import SugarIcon from "../icons/micros/SugarIcon";
import SodiumIcon from "../icons/micros/SodiumIcon";
import HealthIcon from "../icons/micros/HealthIcon";
import { type Href, Link } from "expo-router";
import { MicrosType } from "@/lib/db/types";
import { getTargets } from "@/config/nutrientsConfig";
import useProgress from "@/lib/hooks/reanimated/useProgress";
import { gutter, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { useTranslation } from "@/lib/i18n";

type Micro = {
  name: string;
  value: number;
  target: number;
  Icon: ComponentType<LucideProps>;
  color: string;
  unit?: string;
};

type Props = {
  totalMicros: MicrosType;
  dayIndex?: number;
  /** Where the quality card leads. Defaults to the day's nutrients screen. */
  href?: Href;
  /** Adapted daily fibre target (g) when available; falls back to config default. */
  fiberTarget?: number;
};

export default function HomeMicroSummary({ totalMicros, dayIndex = 0, href, fiberTarget }: Props) {
  const { t } = useTranslation();
  const { color } = useColors();
  const targets = {
    score: 100,
    fiber: fiberTarget ?? getTargets("carbs", "fiber")[1],
    sugar: getTargets("carbs", "sugar")[1],
    sodium: getTargets("minerals", "sodium")[1],
  };

  const progress = useProgress();

  const micros: Micro[] = [
    {
      name: t("nutrition.fiber"),
      value: totalMicros.fiber,
      target: targets.fiber,
      Icon: FiberIcon,
      color: color("success"),
      unit: "g",
    },
    {
      name: t("nutrition.sugar"),
      value: totalMicros.sugar,
      target: targets.sugar,
      Icon: SugarIcon,
      color: color("warning"),
      unit: "g",
    },
    {
      name: t("nutrition.sodium"),
      value: totalMicros.sodium * 1000,
      target: targets.sodium,
      Icon: SodiumIcon,
      color: color("textSecondary"),
      unit: "mg",
    },
  ];

  return (
    <View style={styles.container}>
      <Link
        href={href ?? { pathname: "/app/(home)/nutrients", params: { dayIndex } }}
        asChild
      >
        <HomeSummaryCardBig
          item={{
            name: t("nutrition.quality"),
            value: totalMicros.score,
            target: targets.score,
            Icon: HealthIcon,
            color: color("success"),
          }}
          progress={progress}
        />
      </Link>
      <View style={styles.cardsContainer}>
        {micros.map((nutrient) => (
          <HomeSummaryCard
            key={`micro-summary-${nutrient.name}`}
            item={nutrient}
            progress={progress}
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
    paddingHorizontal: gutter,
  },
  cardsContainer: {
    flexDirection: "row",
    gap: space.sm,
  },
});
