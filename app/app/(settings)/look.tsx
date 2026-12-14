import LookGrid from "@/components/body/LookGrid";
import { ScreenMain, ScreenMainScrollView, ScreenMainTitle } from "@/components/ui/screen/ScreenMain";
import { updateFromLook } from "@/lib/body/replan";
import { useProfile } from "@/lib/db/hooks";
import { applyPlanUpdate } from "@/lib/db/repositories/profileRepository";
import { useRouter } from "expo-router";

/** Asked when a step of the plan ends: one tap checks the goal weight. */
export default function LookScreen() {
  const router = useRouter();
  const profile = useProfile();
  const { data } = profile;

  return (
    <ScreenMain edges={[]}>
      <ScreenMainScrollView
        safeAreaProps={{ edges: ["left", "right", "bottom"] }}
      >
        <ScreenMainTitle title="Which body looks like yours now?" description="Tap the closest one." />
        {data && (
          <LookGrid
            data={data}
            onSelect={(key) => {
              const answered = { ...data, look: { key, weight: data.weight } };
              applyPlanUpdate(updateFromLook(profile, answered, Date.now()));
              router.back();
            }}
          />
        )}
      </ScreenMainScrollView>
    </ScreenMain>
  );
}
