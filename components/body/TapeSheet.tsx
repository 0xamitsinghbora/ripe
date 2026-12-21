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
import { addMeasurement, applyPlanUpdate } from "@/lib/db/repositories/profileRepository";
import { planProfile } from "@/lib/nutrition/customTargets";
import type { ProfileData } from "@/shared/domain";

type Props = { visible: boolean; onClose: () => void; data: ProfileData };

function TapeForm({ data, onClose }: { data: ProfileData; onClose: () => void }) {
  const profile = useProfile();
  const [start] = useState(() => startMeasurements(data));
  const [values, setValues] = useState(start);
  // Saving wheels nobody turned would pass a guess off as a measurement.
  const [isTouched, setIsTouched] = useState(data.waist !== undefined);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState(false);

  const save = () => {
    if (isSaving) return;
    setIsSaving(true);
    setError(false);
    const now = Date.now();
    const measured = { ...data, ...values, tapeWeight: data.weight };
    recalibrateBody({ mode: "tape", profile: planProfile(profile), data: measured, now })
      .then((res) => {
        // Numbers from before times were kept: the plan's start is the best date for them.
        const earlier = profile.measurements?.length
          ? undefined
          : withEarlier(undefined, data, data.phaseStartedAt ?? now).at(0);
        applyPlanUpdate(res);
        if (earlier) addMeasurement(earlier);
        addMeasurement({ at: now, ...values });
        onClose();
        Toast.show({ text: "Measurements saved", variant: "success" });
      })
      .catch(() => {
        setError(true);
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
        isFemale={data.sex === "female"}
        isEstimate={!isTouched}
        onChange={(key, cm) => {
          setValues((prev) => ({ ...prev, [key]: cm }));
          setIsTouched(true);
        }}
      />
      {error ? (
        <Text variant="subhead" tone="danger" accessibilityLiveRegion="polite">
          {"Couldn't update your plan. Check your connection and try again."}
        </Text>
      ) : null}
      <Button size="lg" disabled={!isTouched || isSaving} onPress={save}>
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
