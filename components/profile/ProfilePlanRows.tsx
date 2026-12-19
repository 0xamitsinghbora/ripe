import { useRouter } from "expo-router";
import ListRow from "@/components/ui/ListRow";
import ListSection from "@/components/ui/ListSection";
import { useWeighIns } from "@/lib/db/hooks";
import { bodySummary, changeSummary, goalSummary } from "@/lib/profile/profileSummary";
import { trendWeightAt } from "@/lib/progress/trendWeight";
import type { ProfileData } from "@/shared/domain";

/** Where you're going, where you are, and how far you've come. */
export default function ProfilePlanRows({ data, now }: { data: ProfileData; now: number }) {
  const router = useRouter();
  const weighIns = useWeighIns();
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
