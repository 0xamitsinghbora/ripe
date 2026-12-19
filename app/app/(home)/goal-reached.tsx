import { useRouter } from "expo-router";
import { useState } from "react";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import FilledImage from "@/components/body/FilledImage";
import MomentScreen from "@/components/moments/MomentScreen";
import Choice from "@/components/ui/Choice";
import { ScreenFooter, ScreenFooterButton } from "@/components/ui/screen/ScreenFooter";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import { bodyPictures } from "@/lib/body/goalPicture";
import { useProfile, useWeighIns } from "@/lib/db/hooks";
import { dismissPlanNotice } from "@/lib/db/repositories/profileRepository";
import { trendWeightAt } from "@/lib/progress/trendWeight";
import { haptic } from "@/lib/ui/haptics";
import { radius, space } from "@/lib/ui/tokens";
import useColorFamily from "@/lib/ui/useColorFamily";
import useColors from "@/lib/ui/useColors";
import { weightInUnit } from "@/lib/units/conversions";
import { formatWeight } from "@/lib/units/localization";
import useWeightUnit from "@/lib/units/useWeightUnit";
import { WEEK_MS } from "@/shared/math";
import { maintainBand } from "@/shared/nutrition/maintainBand";

const CHOICES = ["keep", "stronger", "lose"] as const;
type Next = (typeof CHOICES)[number];

const ACTIONS: Record<Next, string> = {
  keep: "Start maintenance",
  stronger: "Make my workout plan",
  lose: "Set a new goal",
};

/** DT-14: the goal weight is reached. Maintenance is already on; this says so, and offers what's next. */
export default function GoalReachedScreen() {
  const router = useRouter();
  const { color } = useColors();
  const { height } = useWindowDimensions();
  const { tint, ink } = useColorFamily("fiber");
  const unit = useWeightUnit();
  const { data, targets } = useProfile();
  const weighIns = useWeighIns();
  const [next, setNext] = useState<Next>("keep");
  if (!data) return null;

  const last = weighIns.at(-1);
  const trend = (last ? trendWeightAt(weighIns, last.at) : undefined) ?? last?.kg ?? data.weight;
  const first = weighIns.at(0);
  const reachedAt = data.goalReachedAt ?? last?.at;
  const weeks = first && reachedAt ? Math.round((reachedAt - first.at) / WEEK_MS) : 0;
  const band = maintainBand(data.maintainAroundKg ?? trend, trend);
  const inUnit = (kg: number) => String(Math.round(weightInUnit(kg, unit)));
  const subtitles: Record<Next, string> = {
    keep: `${Math.round(targets.calories).toLocaleString("en-IN")} kcal a day · stay within ${inUnit(band.low)} to ${inUnit(band.high)}\u00a0${unit}`,
    stronger: "A plan to build muscle, on the days you choose",
    lose: "Set a new goal",
  };
  const titles: Record<Next, string> = {
    keep: "Keep this weight",
    stronger: "Get stronger",
    lose: "Lose a little more",
  };

  const go = () => {
    haptic.success();
    dismissPlanNotice();
    if (next === "stronger") router.replace("/app/(workout)/generate?goal=build");
    else if (next === "lose") router.replace("/app/(settings)/goal");
    else router.back();
  };

  return (
    <MomentScreen
      top={space["2xl"]}
      picture={
        <View style={[styles.stage, { backgroundColor: tint, height: Math.min(300, height * 0.34) }]}>
          <FilledImage source={bodyPictures(data).goal} style={styles.figure} />
          <View style={[styles.pill, { backgroundColor: color("surface") }]}>
            <Text variant="caption" weight="700" color={ink} numeric>
              {[formatWeight(trend, data.measurementSystem), weeks > 0 ? `${weeks} ${weeks === 1 ? "week" : "weeks"}` : ""]
                .filter(Boolean)
                .join(" · ")}
            </Text>
          </View>
        </View>
      }
      title="You made it. Now let's keep it."
      footer={
        <ScreenFooter>
          <ScreenFooterButton size="lg" onPress={go}>
            {ACTIONS[next]}
          </ScreenFooterButton>
        </ScreenFooter>
      }
    >
      <Surface padding="md" style={styles.choices} accessibilityRole="radiogroup">
        {CHOICES.map((choice) => (
          <Choice
            key={choice}
            title={titles[choice]}
            subtitle={subtitles[choice]}
            selected={choice === next}
            onPress={() => {
              setNext(choice);
            }}
          />
        ))}
      </Surface>
    </MomentScreen>
  );
}

const styles = StyleSheet.create({
  stage: { borderRadius: radius.lg, overflow: "hidden", justifyContent: "flex-end" },
  figure: { width: "100%", height: "94%" },
  pill: {
    position: "absolute",
    top: space.lg,
    start: space.lg,
    borderRadius: radius.full,
    paddingHorizontal: space.md,
    paddingVertical: 6,
  },
  choices: { gap: space.sm },
});
