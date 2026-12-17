import { useState } from "react";
import { useRouter } from "expo-router";
import TapeFields from "@/components/body/TapeFields";
import SafeArea from "@/components/ui/SafeArea";
import { Toast } from "@/components/ui/Toast";
import { ScreenFooter, ScreenFooterButton } from "@/components/ui/screen/ScreenFooter";
import { ScreenMain, ScreenMainTitle } from "@/components/ui/screen/ScreenMain";
import { recalibrateBody } from "@/lib/api/client";
import assessBody from "@/lib/body/assessBody";
import estimateMeasurements from "@/lib/body/estimateMeasurements";
import { useProfile } from "@/lib/db/hooks";
import { applyPlanUpdate } from "@/lib/db/repositories/profileRepository";
import { computeFfmi } from "@/lib/nutrition/bodyProjection";
import { space } from "@/lib/ui/tokens";
import type { ProfileData } from "@/shared/domain";

/** Wheels start at the last measurements, or at typical ones for this body. */
function getStart(data: ProfileData) {
  const { sex, height, weight } = data;
  const { bodyFat } = assessBody({ ...data, neck: undefined, waist: undefined, hip: undefined });
  const typical = estimateMeasurements(sex, height, bodyFat, computeFfmi(weight, bodyFat, height));
  return {
    neck: data.neck ?? typical.neck,
    waist: data.waist ?? typical.waist,
    hip: data.hip ?? typical.hip,
  };
}

function TapeForm({ data }: { data: ProfileData }) {
  const router = useRouter();
  const profile = useProfile();
  const [start] = useState(() => getStart(data));
  const [values, setValues] = useState(start);
  // Saving wheels nobody turned would pass a guess off as a measurement.
  const [isTouched, setIsTouched] = useState(false);
  const [saving, setSaving] = useState(false);

  const save = () => {
    if (saving) return;
    setSaving(true);
    const measured = { ...data, ...values, tapeWeight: data.weight };
    void recalibrateBody({ mode: "tape", profile, data: measured, now: Date.now() })
      .then((res) => {
        applyPlanUpdate(res);
        router.back();
      })
      .catch(() => {
        Toast.show({ text: "Could not reach server to update your plan. Try again online.", variant: "error" });
      })
      .finally(() => {
        setSaving(false);
      });
  };

  return (
    <>
      <SafeArea edges={["left", "right"]} style={{ flex: 1, paddingHorizontal: space.lg }}>
        <ScreenMainTitle description="Got a measuring tape? It takes a minute." />
        <TapeFields
          values={start}
          isMetric={data.measurementSystem !== "imperial"}
          isFemale={data.sex === "female"}
          onChange={(key, cm) => {
            setValues((prev) => ({ ...prev, [key]: cm }));
            setIsTouched(true);
          }}
        />
      </SafeArea>
      <ScreenFooter>
        <ScreenFooterButton disabled={!isTouched || saving} onPress={save}>
          {saving ? "Saving..." : "Save"}
        </ScreenFooterButton>
      </ScreenFooter>
    </>
  );
}

/** Optional: a tape tells fat from muscle, which a scale can't. */
export default function TapeScreen() {
  const { data } = useProfile();

  return (
    <ScreenMain edges={[]}>
      {data && <TapeForm data={data} />}
    </ScreenMain>
  );
}
