import { useState } from "react";
import TapeFields from "@/components/body/TapeFields";
import Button from "@/components/ui/Button";
import ModalSheet from "@/components/ui/ModalSheet";
import Text from "@/components/ui/Text";
import { Toast } from "@/components/ui/Toast";
import { recalibrateBody } from "@/lib/api/client";
import { withEarlier } from "@/lib/body/measurements";
import { startMeasurements } from "@/lib/body/startMeasurements";
import { useProfile } from "@/lib/db/hooks";
import { addMeasurement, applyPlanUpdate, updateProfileData } from "@/lib/db/repositories/profileRepository";
import { planProfile } from "@/lib/nutrition/customTargets";
import logError from "@/lib/utils/logError";
import type { ProfileData } from "@/shared/domain";

type Props = { visible: boolean; onClose: () => void; data: ProfileData };

function TapeForm({ data, onClose }: { data: ProfileData; onClose: () => void }) {
  const profile = useProfile();
  const isFemale = data.sex === "female";
  const [start] = useState(() => startMeasurements(data));
  const [values, setValues] = useState(start);
  // Require all needed tape sites to be actually measured (not guessed defaults on legacy profiles).
  const [touchedSites, setTouchedSites] = useState<Set<"neck" | "waist" | "hip">>(() => {
    const set = new Set<"neck" | "waist" | "hip">();
    if (data.neck !== undefined) set.add("neck");
    if (data.waist !== undefined) set.add("waist");
    if (data.hip !== undefined) set.add("hip");
    return set;
  });
  const isComplete =
    touchedSites.has("neck") && touchedSites.has("waist") && (!isFemale || touchedSites.has("hip"));
  const [isSaving, setIsSaving] = useState(false);

  const save = () => {
    if (isSaving || !isComplete) return;
    setIsSaving(true);
    const now = Date.now();
    const measured = { ...data, ...values, tapeWeight: data.weight };
    const earlier = profile.measurements?.length
      ? undefined
      : withEarlier(undefined, data, data.phaseStartedAt ?? now).at(0);
    recalibrateBody({ mode: "tape", profile: planProfile(profile), data: measured, now })
      .then((res) => {
        applyPlanUpdate(res);
        if (earlier) addMeasurement(earlier);
        addMeasurement({ at: now, ...values });
        onClose();
        Toast.show({ text: "Measurements saved", variant: "success" });
      })
      .catch((err: unknown) => {
        logError("TapeSheet.recalibrateBody", err);
        // Save locally offline so measurements are never lost; plan recalibrates when online.
        updateProfileData(measured);
        if (earlier) addMeasurement(earlier);
        addMeasurement({ at: now, ...values });
        onClose();
        Toast.show({ text: "Measurements saved offline", variant: "success" });
      })
      .finally(() => {
        setIsSaving(false);
      });
  };

  return (
    <>
      <Text variant="title2" accessibilityRole="header">
        Add measurements
      </Text>
      <TapeFields
        values={start}
        isMetric={data.measurementSystem !== "imperial"}
        isFemale={isFemale}
        isEstimate={!isComplete}
        onChange={(key, cm) => {
          setValues((prev) => ({ ...prev, [key]: cm }));
          setTouchedSites((prev) => new Set(prev).add(key));
        }}
      />
      <Button size="lg" disabled={!isComplete || isSaving} onPress={save}>
        {isSaving ? "Saving…" : "Save"}
      </Button>
    </>
  );
}

/** Neck, waist and hips on wheels. Saving works the plan out again. */
export default function TapeSheet({ visible, onClose, data }: Props) {
  return (
    <ModalSheet visible={visible} onClose={onClose}>
      <TapeForm data={data} onClose={onClose} />
    </ModalSheet>
  );
}
