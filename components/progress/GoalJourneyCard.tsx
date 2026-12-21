import { useRouter } from "expo-router";
import { StyleSheet, View } from "react-native";
import FilledImage from "@/components/body/FilledImage";
import PressableScale from "@/components/ui/PressableScale";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import { bodyPictures } from "@/lib/body/goalPicture";
import { useProfile, useWeighIns } from "@/lib/db/hooks";
import { shortMonthLabel } from "@/lib/profile/profileSummary";
import { trendWeightAt } from "@/lib/progress/trendWeight";
import { goalShare, weeksToGo } from "@/lib/progress/weightProgress";
import { radius, space } from "@/lib/ui/tokens";
import useColorFamily from "@/lib/ui/useColorFamily";
import { formatWeight } from "@/lib/units/localization";
import { getArrival } from "@/shared/nutrition/planTime";

/** You today and at your goal, with how far along you are between them. Opens the way there. */
export default function GoalJourneyCard({ now }: { now: number }) {
  const router = useRouter();
  const { data: bar, tint } = useColorFamily("fiber");
  const { data } = useProfile();
  const weighIns = useWeighIns();
  const goalKg = data?.phases?.at(-1)?.targetWeight;
  if (!data || goalKg === undefined || data.goalReachedAt !== undefined) return null;
  const startKg = weighIns.at(0)?.kg ?? data.weight;
  if (Math.abs(goalKg - startKg) < 0.5) return null;

  const until = Math.max(now, weighIns.at(-1)?.at ?? 0);
  const nowKg = trendWeightAt(weighIns, until) ?? data.weight;
  const percent = Math.round(goalShare(startKg, nowKg, goalKg) * 100);
  const weeks = weeksToGo(data, now);
  const arrival = getArrival(data);
  const eta = arrival !== undefined && arrival > now ? shortMonthLabel(arrival, now) : undefined;
  const left = weeks === undefined ? undefined : weeks <= 1 ? "about a week to go" : `about ${weeks} weeks to go`;
  const line = [`${percent}% there`, left, eta].filter(Boolean).join(" · ");
  const pictures = bodyPictures(data);
  const from = formatWeight(startKg, data.measurementSystem);
  const to = formatWeight(goalKg, data.measurementSystem);

  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={`Your journey. ${line}. From ${from} to ${to}`}
      accessibilityHint="See yourself along the way"
      onPress={() => {
        router.push("/app/(home)/future-self");
      }}
    >
      <Surface padding="lg" style={styles.content}>
        <View>
          <Text variant="title2">Your journey</Text>
          <Text variant="caption" tone="textSecondary" numeric>
            {line}
          </Text>
        </View>
        <View style={styles.row}>
          <FilledImage source={pictures.now} style={styles.figure} />
          <View style={styles.middle}>
            <View style={[styles.track, { backgroundColor: tint }]}>
              <View style={[styles.fill, { width: `${percent}%`, backgroundColor: bar }]} />
            </View>
            <View style={styles.ends}>
              <Text variant="caption" weight="700" numeric>
                {from}
              </Text>
              <Text variant="caption" tone="textSecondary" numeric>
                {to}
              </Text>
            </View>
          </View>
          <FilledImage source={pictures.goal} style={[styles.figure, styles.goal]} />
        </View>
      </Surface>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  content: { gap: space.md },
  row: { flexDirection: "row", alignItems: "center", gap: space.sm },
  figure: { width: 76, height: 120 },
  goal: { opacity: 0.45 },
  middle: { flex: 1, minWidth: 0, gap: space.xs },
  track: { height: 8, borderRadius: radius.full, overflow: "hidden" },
  fill: { height: "100%", borderRadius: radius.full },
  ends: { flexDirection: "row", justifyContent: "space-between" },
});
