import { type Href, useRouter } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import HomeJourneyCard, { useJourney } from "@/components/home/HomeJourneyCard";
import HomeTrends from "@/components/home/HomeTrends";
import GoalJourneyCard from "@/components/progress/GoalJourneyCard";
import PlateauCards from "@/components/progress/PlateauCards";
import WeightTrendCard from "@/components/progress/WeightTrendCard";
import ListRow from "@/components/ui/ListRow";
import ListSection from "@/components/ui/ListSection";
import { ScreenFooter, ScreenFooterButton } from "@/components/ui/screen/ScreenFooter";
import { ScreenMain, ScreenMainScrollView } from "@/components/ui/screen/ScreenMain";
import LogWeightModal from "@/components/weight/LogWeightModal";
import { cycleValue } from "@/lib/body/cycle";
import { useCycleLog } from "@/lib/body/cycleStore";
import { formatSavedWaist, savedWaist } from "@/lib/body/startMeasurements";
import { useProfile } from "@/lib/db/hooks";
import { useProgressPhotos } from "@/lib/db/repositories/progressPhotoRepository";
import { photoSummary } from "@/lib/progress/photoSummary";
import { photosOfGroup } from "@/lib/progress/progressPhotos";
import { useVisitTime } from "@/lib/progress/useProgress";
import { hasSkinGoal } from "@/lib/skin/hasSkinGoal";
import { activeLifestyleConditions, type LifestyleCondition } from "@/shared/domain";
import { HEALTH_GOAL_FOCUS_LABELS } from "@/shared/progress/healthMarkers";

const CONDITION_LABELS: Record<LifestyleCondition, string> = {
  pcos: "PCOS",
  hypothyroidism: "Thyroid",
  prediabetes: "Prediabetes",
};

/** TD-20: the weight line, the way to the goal, and everything else that moves. */
export default function ProgressScreen() {
  const router = useRouter();
  const now = useVisitTime();
  const { data } = useProfile();
  const journey = useJourney();
  const photos = useProgressPhotos();
  const cycle = useCycleLog();
  const [isLogging, setIsLogging] = useState(false);
  const waist = data ? savedWaist(data) : undefined;

  return (
    <ScreenMain edges={[]}>
      <ScreenMainScrollView safeAreaProps={{ edges: ["left", "right"] }}>
        <View style={styles.stack}>
          <PlateauCards />
          <WeightTrendCard now={now} />
          <GoalJourneyCard now={now} />
          {/* With one stop left, the card above already shows the whole way. */}
          {journey && journey.view.total > 1 ? <HomeJourneyCard /> : null}
          <ListSection>
            <ListRow
              title="Measurements"
              value={waist === undefined ? "Add tape" : formatSavedWaist(waist, data?.measurementSystem)}
              onPress={() => {
                router.push("/app/(settings)/tape");
              }}
            />
            <ListRow
              title="Body photos"
              subtitle={photoSummary(
                photosOfGroup(photos, "body").map((p) => p.takenAt),
                now,
              )}
              onPress={() => {
                router.push("/app/(home)/photos");
              }}
            />
            {hasSkinGoal(data, photosOfGroup(photos, "face").length) ? (
              <ListRow
                title="Face & skin photos"
                subtitle={photoSummary(
                  photosOfGroup(photos, "face").map((p) => p.takenAt),
                  now,
                )}
                onPress={() => {
                  router.push({ pathname: "/app/(home)/photos", params: { pose: "face" } });
                }}
              />
            ) : null}
            {data?.sex === "female" ? (
              <ListRow
                title="Period & cycle"
                value={cycleValue(cycle, now, data.menopauseStage)}
                onPress={() => {
                  router.push("/app/(settings)/cycle");
                }}
              />
            ) : null}
            <ListRow
              title="Weekly reports"
              onPress={() => {
                router.push("/app/(home)/weekly-report");
              }}
            />
            <ListRow
              title="52-week summary"
              subtitle="Weight, waist, calories, steps & sleep"
              onPress={() => {
                router.push("/app/(home)/weekly-summary" as Href);
              }}
            />
            <ListRow
              title="Health markers"
              value={data?.healthGoalFocus ? HEALTH_GOAL_FOCUS_LABELS[data.healthGoalFocus] : undefined}
              subtitle={(() => {
                const conditions = activeLifestyleConditions(data).map((c) => CONDITION_LABELS[c]);
                return conditions.length > 0
                  ? `${conditions.join(" · ")} · Blood tests, BP & resting HR`
                  : "Blood tests, blood pressure & resting HR";
              })()}
              onPress={() => {
                router.push("/app/(settings)/health-markers" as Href);
              }}
            />
          </ListSection>
          <HomeTrends />
        </View>
      </ScreenMainScrollView>
      <ScreenFooter>
        <ScreenFooterButton
          size="lg"
          onPress={() => {
            setIsLogging(true);
          }}
        >
          {"Log weight"}
        </ScreenFooterButton>
      </ScreenFooter>
      <LogWeightModal visible={isLogging} setVisible={setIsLogging} />
    </ScreenMain>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 14 },
});
