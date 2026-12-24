import { useState } from "react";
import { StyleSheet, View } from "react-native";
import TapeFields from "@/components/body/TapeFields";
import Button from "@/components/ui/Button";
import ModalSheet from "@/components/ui/ModalSheet";
import Text from "@/components/ui/Text";
import TextInput from "@/components/ui/TextInput";
import { Toast } from "@/components/ui/Toast";
import { recalibrateBody } from "@/lib/api/client";
import { withEarlier } from "@/lib/body/measurements";
import { startMeasurements } from "@/lib/body/startMeasurements";
import { useProfile } from "@/lib/db/hooks";
import { addMeasurement, applyPlanUpdate, updateProfileData } from "@/lib/db/repositories/profileRepository";
import { planProfile } from "@/lib/nutrition/customTargets";
import { space } from "@/lib/ui/tokens";
import { cmToIn, inToCm } from "@/lib/units/conversions";
import logError from "@/lib/utils/logError";
import type { ProfileData, TapeEntry } from "@/shared/domain";

type Props = { visible: boolean; onClose: () => void; data: ProfileData };

function parseOptionalSite(raw: string, isMetric: boolean): number | undefined {
  const num = Number(raw.trim().replace(",", "."));
  if (!Number.isFinite(num) || num <= 0) return undefined;
  const cm = isMetric ? num : inToCm(num);
  if (cm < 30 || cm > 250) return undefined;
  return Math.round(cm * 10) / 10;
}

function TapeForm({ data, onClose }: { data: ProfileData; onClose: () => void }) {
  const profile = useProfile();
  const isFemale = data.sex === "female";
  const isMetric = data.measurementSystem !== "imperial";
  const unit = isMetric ? "cm" : "in";
  const lastEntry = profile.measurements?.at(-1);
  const toText = (cm: number | undefined) =>
    cm === undefined ? "" : String(Math.round((isMetric ? cm : cmToIn(cm)) * 10) / 10);

  const [start] = useState(() => startMeasurements(data));
  const [values, setValues] = useState(start);
  const [upperText, setUpperText] = useState(() => toText(lastEntry?.upperWaist));
  const [lowerText, setLowerText] = useState(() => toText(lastEntry?.lowerWaist));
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
    const upperWaist = parseOptionalSite(upperText, isMetric);
    const lowerWaist = parseOptionalSite(lowerText, isMetric);
    const entry: TapeEntry = {
      at: now,
      ...values,
      ...(upperWaist !== undefined ? { upperWaist } : {}),
      ...(lowerWaist !== undefined ? { lowerWaist } : {}),
    };
    const measured = { ...data, ...values, tapeWeight: data.weight };
    const earlier = profile.measurements?.length
      ? undefined
      : withEarlier(undefined, data, data.phaseStartedAt ?? now).at(0);
    recalibrateBody({ mode: "tape", profile: planProfile(profile), data: measured, now })
      .then((res) => {
        applyPlanUpdate(res);
        if (earlier) addMeasurement(earlier);
        addMeasurement(entry);
        onClose();
        Toast.show({ text: "Measurements saved", variant: "success" });
      })
      .catch((err: unknown) => {
        logError("TapeSheet.recalibrateBody", err);
        // Save locally offline so measurements are never lost; plan recalibrates when online.
        updateProfileData(measured);
        if (earlier) addMeasurement(earlier);
        addMeasurement(entry);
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
        isMetric={isMetric}
        isFemale={isFemale}
        isEstimate={!isComplete}
        onChange={(key, cm) => {
          setValues((prev) => ({ ...prev, [key]: cm }));
          setTouchedSites((prev) => new Set(prev).add(key));
        }}
      />
      <View style={styles.splitRow}>
        <View style={styles.splitInput}>
          <TextInput
            label={`Upper waist (${unit})`}
            value={upperText}
            onChangeText={setUpperText}
            keyboardType="decimal-pad"
            placeholder="Optional"
          />
        </View>
        <View style={styles.splitInput}>
          <TextInput
            label={`Lower waist (${unit})`}
            value={lowerText}
            onChangeText={setLowerText}
            keyboardType="decimal-pad"
            placeholder="Optional"
          />
        </View>
      </View>
      <Button size="lg" disabled={!isComplete || isSaving} onPress={save}>
        {isSaving ? "Saving…" : "Save"}
      </Button>
    </>
  );
}

/** Neck, waist, hips on wheels plus optional upper & lower waist. Saving works the plan out again. */
export default function TapeSheet({ visible, onClose, data }: Props) {
  return (
    <ModalSheet visible={visible} onClose={onClose}>
      <TapeForm data={data} onClose={onClose} />
    </ModalSheet>
  );
}

const styles = StyleSheet.create({
  splitRow: { flexDirection: "row", gap: space.sm },
  splitInput: { flex: 1, minWidth: 0 },
});
