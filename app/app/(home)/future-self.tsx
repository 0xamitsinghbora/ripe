import { useState } from "react";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import FilledImage from "@/components/body/FilledImage";
import PictureCard from "@/components/body/PictureCard";
import { ScreenMain, ScreenMainScrollView } from "@/components/ui/screen/ScreenMain";
import Slider from "@/components/ui/Slider";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import assessBody from "@/shared/body/assessBody";
import { getAvatar } from "@/lib/body/avatars";
import { futureSelfAt, futureSelfSteps, shareOf } from "@/lib/body/futureSelf";
import { bodyPictures } from "@/lib/body/goalPicture";
import { useProfile, useWeighIns } from "@/lib/db/hooks";
import { monthLabel } from "@/lib/profile/profileSummary";
import { trendWeightAt } from "@/lib/progress/trendWeight";
import { useVisitTime } from "@/lib/progress/useProgress";
import { radius, space } from "@/lib/ui/tokens";
import useLargeText from "@/lib/ui/useLargeText";
import useColors from "@/lib/ui/useColors";
import { formatWeight } from "@/lib/units/localization";
import type { ProfileData } from "@/shared/domain";

/** Two shares closer than this are the same point on the line. */
const SAME = 0.02;
/** The picture's share of the screen, so the slider and the cards stay in view on a short phone. */
const STAGE_SHARE = 0.46;
const STAGE_MAX = 400;

function FutureSelf({ data }: { data: ProfileData }) {
  const { color } = useColors();
  const isLarge = useLargeText();
  const now = useVisitTime();
  const stage = Math.min(STAGE_MAX, useWindowDimensions().height * STAGE_SHARE);
  const weighIns = useWeighIns();
  const [share, setShare] = useState(0);
  const nowKg = trendWeightAt(weighIns, Math.max(now, weighIns.at(-1)?.at ?? 0)) ?? data.weight;
  const body = assessBody(data);
  const steps = futureSelfSteps({ data, nowKg, bodyFat: body.bodyFat, start: data.phaseStartedAt ?? now, now });
  const pictures = bodyPictures(data);
  const hasWay = steps.length > 1;

  const pictureAt = (at: number) => {
    const { look } = futureSelfAt(steps, at);
    if (at >= 1) return pictures.goal;
    // Until the next picture is reached, it's still you today.
    return look === steps[0].look ? pictures.now : getAvatar(data.sex, look, body.muscle).source;
  };
  const weight = (kg: number) => formatWeight(kg, data.measurementSystem);
  const point = futureSelfAt(steps, share);
  const when = share === 0 ? "today" : `around ${monthLabel(point.at, now)}`;
  const middle = steps.length > 2 ? shareOf(steps, steps[Math.floor(steps.length / 2)]) : 0.5;
  const stops = [0, middle, 1];

  return (
    <View style={styles.stack}>
      <Surface padding="none" style={[styles.stage, { height: stage }]}>
        <FilledImage source={pictureAt(share)} style={isLarge ? styles.figureLow : styles.figure} />
        <View style={[styles.pill, { backgroundColor: color("accent") }]}>
          <Text variant="caption" weight="700" color={color("onAccent")} numeric>
            {`${weight(point.weightKg)} · ${when}`}
          </Text>
        </View>
      </Surface>
      {hasWay ? (
        <>
          <View>
            <Slider
              value={share}
              onChange={(at) => {
                // Close to a card's point, the slider rests on it, so both name the same month.
                setShare(stops.find((stop) => Math.abs(at - stop) < 2 * SAME) ?? at);
              }}
              accessibilityLabel="Along the way to your goal"
              valueText={`${weight(point.weightKg)}, ${when}`}
            />
            <View style={styles.ends}>
              <Text variant="caption" tone="textSecondary" numeric>
                {`Today · ${weight(steps[0].weightKg)}`}
              </Text>
              <Text variant="caption" tone="textSecondary" numeric>
                {`Goal · ${weight(steps[steps.length - 1].weightKg)}`}
              </Text>
            </View>
          </View>
          <View style={styles.cards} accessibilityRole="radiogroup">
            {stops.map((stop, i) => (
              <PictureCard
                key={stop}
                label={i === 0 ? "Now" : monthLabel(futureSelfAt(steps, stop).at, now)}
                selected={Math.abs(share - stop) < SAME}
                onPress={() => {
                  setShare(stop);
                }}
              >
                <FilledImage source={pictureAt(stop)} style={styles.small} />
              </PictureCard>
            ))}
          </View>
        </>
      ) : (
        <Text variant="subhead" tone="textSecondary" style={styles.kept}>
          You&apos;re where you want to be. This is you, kept.
        </Text>
      )}
    </View>
  );
}

/** DT-01: drag along the way to the goal and see yourself at each step, with a month to it. */
export default function FutureSelfScreen() {
  const { data } = useProfile();
  return (
    <ScreenMain edges={[]}>
      <ScreenMainScrollView safeAreaProps={{ edges: ["left", "right"] }}>
        {data ? <FutureSelf data={data} /> : null}
      </ScreenMainScrollView>
    </ScreenMain>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 14 },
  stage: { justifyContent: "flex-end", alignItems: "center", overflow: "hidden", paddingBottom: space.lg },
  figure: { width: "100%", height: "86%" },
  // Large text makes the pill taller; the head stays clear of it.
  figureLow: { width: "100%", height: "74%" },
  pill: {
    position: "absolute",
    top: space.lg,
    start: space.lg,
    borderRadius: radius.full,
    paddingHorizontal: space.md,
    paddingVertical: 6,
  },
  ends: { flexDirection: "row", justifyContent: "space-between" },
  cards: { flexDirection: "row", gap: space.sm },
  small: { width: "100%", height: 74 },
  kept: { textAlign: "center" },
});
