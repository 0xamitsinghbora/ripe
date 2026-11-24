import TapeFields from "@/components/body/TapeFields";
import { ScreenFooter, ScreenFooterButton } from "@/components/ui/screen/ScreenFooter";
import { ScreenHeader, ScreenHeaderBackButton } from "@/components/ui/screen/ScreenHeader";
import { ScreenMain, ScreenMainTitle } from "@/components/ui/screen/ScreenMain";
import SafeArea from "@/components/ui/SafeArea";
import assessBody from "@/lib/body/assessBody";
import estimateMeasurements from "@/lib/body/estimateMeasurements";
import { updateFromTape } from "@/lib/body/replan";
import { useProfile } from "@/lib/db/hooks";
import { applyPlanUpdate } from "@/lib/db/repositories/profileRepository";
import type { ProfileData } from "@/lib/db/types";
import useScrollY from "@/lib/hooks/reanimated/useScrollY";
import { useTranslation } from "@/lib/i18n";
import { computeFfmi } from "@/lib/nutrition/bodyProjection";
import { space } from "@/lib/ui/tokens";
import { useRouter } from "expo-router";
import { useState } from "react";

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
  const { t } = useTranslation();
  const router = useRouter();
  const profile = useProfile();
  const [start] = useState(() => getStart(data));
  const [values, setValues] = useState(start);
  // Saving wheels nobody turned would pass a guess off as a measurement.
  const [isTouched, setIsTouched] = useState(false);

  const save = () => {
    const measured = { ...data, ...values, tapeWeight: data.weight };
    applyPlanUpdate(updateFromTape(profile, measured, Date.now()));
    router.back();
  };

  return (
    <>
      <SafeArea edges={["left", "right"]} style={{ flex: 1, paddingHorizontal: space.lg }}>
        <ScreenMainTitle title={t("measure.accurate")} description={t("measure.accurateBody")} />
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
        <ScreenFooterButton disabled={!isTouched} onPress={save}>
          {t("common.save")}
        </ScreenFooterButton>
      </ScreenFooter>
    </>
  );
}

/** Optional: a tape tells fat from muscle, which a scale can't. */
export default function TapeScreen() {
  const { scrollY } = useScrollY();
  const { data } = useProfile();

  return (
    <ScreenMain edges={[]}>
      <ScreenHeader scrollY={scrollY}>
        <ScreenHeaderBackButton />
      </ScreenHeader>
      {data && <TapeForm data={data} />}
    </ScreenMain>
  );
}
