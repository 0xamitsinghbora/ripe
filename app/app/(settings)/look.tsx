import { useState } from "react";
import { useRouter } from "expo-router";
import LookGrid from "@/components/body/LookGrid";
import { ScreenMain, ScreenMainScrollView, ScreenMainTitle } from "@/components/ui/screen/ScreenMain";
import { Toast } from "@/components/ui/Toast";
import { recalibrateFromLook } from "@/lib/body/recalibrate";
import { useProfile } from "@/lib/db/hooks";
import logError from "@/lib/utils/logError";

/** Asked when a step of the plan ends: one tap checks the goal weight via the server. */
export default function LookScreen() {
  const router = useRouter();
  const profile = useProfile();
  const { data } = profile;
  const [saving, setSaving] = useState(false);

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
              if (saving) return;
              setSaving(true);
              void recalibrateFromLook(profile, data, key)
                .then(() => {
                  router.back();
                })
                .catch((err: unknown) => {
                  logError("LookScreen.recalibrateFromLook", err);
                  Toast.show({ text: "Could not reach server to update your plan. Try again online.", variant: "error" });
                })
                .finally(() => {
                  setSaving(false);
                });
            }}
          />
        )}
      </ScreenMainScrollView>
    </ScreenMain>
  );
}
