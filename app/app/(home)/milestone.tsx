import { useLocalSearchParams, useRouter } from "expo-router";
import { Share, StyleSheet, useWindowDimensions, View } from "react-native";
import FilledImage from "@/components/body/FilledImage";
import MomentScreen from "@/components/moments/MomentScreen";
import Button from "@/components/ui/Button";
import ProgressRing from "@/components/ui/ProgressRing";
import { ScreenFooter } from "@/components/ui/screen/ScreenFooter";
import { bodyPictures } from "@/lib/body/goalPicture";
import { useProfile, useWeighIns } from "@/lib/db/hooks";
import { MILESTONE_PCTS, milestoneCopy, milestonePlace, milestoneSentence } from "@/lib/progress/milestones";
import { trendWeightAt } from "@/lib/progress/trendWeight";
import { goalShare } from "@/lib/progress/weightProgress";
import { space } from "@/lib/ui/tokens";
import { weightInUnit } from "@/lib/units/conversions";
import useWeightUnit from "@/lib/units/useWeightUnit";
import logError from "@/lib/utils/logError";
import { WEEK_MS } from "@/shared/math";

const RING = 260;
/** On a short phone the ring gives way, so the words and buttons fit under it. */
const RING_SHARE = 0.32;

/** DT-02: shown once, when the weight line passes 5%, 10% or 15% lost. */
export default function MilestoneScreen() {
  const router = useRouter();
  const unit = useWeightUnit();
  const { height } = useWindowDimensions();
  const { data } = useProfile();
  const weighIns = useWeighIns();
  const params = useLocalSearchParams<{ pct?: string }>();
  const pct = MILESTONE_PCTS.find((m) => String(m) === params.pct);
  const first = weighIns.at(0);
  const last = weighIns.at(-1);
  if (!data || !first || !last || pct === undefined) return null;

  const nowKg = trendWeightAt(weighIns, last.at) ?? last.kg;
  const goalKg = data.phases?.at(-1)?.targetWeight;
  const weeks = Math.max(1, Math.round((last.at - first.at) / WEEK_MS));
  const { title, lead } = milestoneCopy(pct, weightInUnit(first.kg, unit), weightInUnit(nowKg, unit), weeks, unit);
  const place = milestonePlace(pct, first.kg, goalKg);

  const ring = Math.round(Math.min(RING, height * RING_SHARE));

  const share = () => {
    // No numbers: what to say about a body is the person's own choice.
    Share.share({ message: "I just passed a milestone I'm proud of, one meal at a time, with Ripe." }).catch((error: unknown) => {
      logError("Share milestone", error);
    });
  };

  return (
    <MomentScreen
      top={ring < RING ? space.lg : space["4xl"]}
      centered
      picture={
        <View style={[styles.stage, { width: ring, height: ring * 1.15 }]}>
          <View style={styles.ring}>
            <ProgressRing
              size={ring}
              strokeWidth={10}
              progress={goalKg === undefined ? pct / 100 : goalShare(first.kg, nowKg, goalKg)}
            >
              <View />
            </ProgressRing>
          </View>
          <FilledImage source={bodyPictures(data).now} style={{ width: ring, height: ring * 1.08 }} />
        </View>
      }
      overline={`Milestone · ${place.number} of ${place.total}`}
      title={title}
      lead={`${lead} ${milestoneSentence(data.lifestyleConditions)}`}
      footer={
        <ScreenFooter shadow={false} style={styles.footer}>
          <Button
            size="lg"
            onPress={() => {
              router.back();
            }}
          >
            Keep going
          </Button>
          <Button variant="text" onPress={share}>
            Share privately
          </Button>
        </ScreenFooter>
      }
    />
  );
}

const styles = StyleSheet.create({
  stage: { justifyContent: "flex-end" },
  ring: { position: "absolute", top: 0 },
  footer: { flexDirection: "column", gap: space.xs },
});
