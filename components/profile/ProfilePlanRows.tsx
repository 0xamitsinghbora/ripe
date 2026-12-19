import { useRouter } from "expo-router";
import ListRow from "@/components/ui/ListRow";
import ListSection from "@/components/ui/ListSection";
import { Toast } from "@/components/ui/Toast";
import { useWeighIns } from "@/lib/db/hooks";
import {
  DAY_TARGETS_KEY,
  EMPTY_DAY_TARGETS,
  type DayTargetsState,
} from "@/lib/db/repositories/dayTargetRepository";
import { endPlanPause } from "@/lib/plans/pauseActions";
import { restartLabel } from "@/lib/plans/pauseLabel";
import { bodySummary, changeSummary, goalSummary } from "@/lib/profile/profileSummary";
import { trendWeightAt } from "@/lib/progress/trendWeight";
import { useStoredJson } from "@/lib/storage/mmkv";
import type { ProfileData } from "@/shared/domain";

/** Where you're going, where you are, and how far you've come. */
export default function ProfilePlanRows({ data, now }: { data: ProfileData; now: number }) {
  const router = useRouter();
  const weighIns = useWeighIns();
  const [{ pause }] = useStoredJson<DayTargetsState>(DAY_TARGETS_KEY, EMPTY_DAY_TARGETS);
  const trend = trendWeightAt(weighIns, Math.max(now, weighIns.at(-1)?.at ?? 0)) ?? weighIns.at(-1)?.kg;
  return (
    <ListSection>
      <ListRow
        title="Goal"
        subtitle={goalSummary(data, now)}
        onPress={() => {
          router.push("/app/(settings)/goal");
        }}
      />
      {pause ? (
        <ListRow
          title="End pause now"
          subtitle={`Paused until ${restartLabel(pause.until, now)}`}
          chevron={false}
          onPress={() => {
            endPlanPause();
            Toast.show({ text: "Your plan is on again", variant: "success" });
          }}
        />
      ) : (
        <ListRow
          title="Pause my plan"
          subtitle="Unwell, travelling or a busy week"
          onPress={() => {
            router.push("/app/(settings)/pause");
          }}
        />
      )}
      <ListRow
        title="Body"
        subtitle={bodySummary(data, trend)}
        onPress={() => {
          router.push("/app/(settings)/tape");
        }}
      />
      <ListRow
        title="Progress"
        subtitle={changeSummary(weighIns.length > 1 ? weighIns.at(0) : undefined, trend, data.measurementSystem)}
        onPress={() => {
          router.push("/app/(home)/progress");
        }}
      />
      <ListRow
        title="About you"
        subtitle="Age, height, activity and diet"
        onPress={() => {
          router.push("/app/(settings)/about");
        }}
      />
    </ListSection>
  );
}
