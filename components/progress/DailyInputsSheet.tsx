import { useState } from "react";
import { StyleSheet, View } from "react-native";
import Button from "@/components/ui/Button";
import Chip from "@/components/ui/Chip";
import ModalSheet from "@/components/ui/ModalSheet";
import Text from "@/components/ui/Text";
import TextInput from "@/components/ui/TextInput";
import { Toast } from "@/components/ui/Toast";
import { trackEvent } from "@/lib/analytics";
import { useDailyInput } from "@/lib/db/hooks";
import {
  upsertManualDailyInput,
  type DailyInputPatch,
} from "@/lib/db/repositories/dailyInputsRepository";
import { haptic } from "@/lib/ui/haptics";
import { space } from "@/lib/ui/tokens";
import { formatLocalDate } from "@/lib/units/temporal";

const STRESS_LEVELS: readonly (1 | 2 | 3 | 4 | 5)[] = [1, 2, 3, 4, 5];
const STRESS_LABELS: Record<1 | 2 | 3 | 4 | 5, string> = {
  1: "1 · Calm",
  2: "2 · Low",
  3: "3 · OK",
  4: "4 · High",
  5: "5 · Very high",
};

type Props = {
  visible: boolean;
  /** Local day key "YYYY-MM-DD". */
  day: string;
  onClose: () => void;
};

function DailyInputsForm({ day, onClose }: { day: string; onClose: () => void }) {
  const existing = useDailyInput(day);
  const [stepsText, setStepsText] = useState(existing?.steps !== undefined ? String(existing.steps) : "");
  const [sleepText, setSleepText] = useState(existing?.sleepHours !== undefined ? String(existing.sleepHours) : "");
  const [stress, setStress] = useState<1 | 2 | 3 | 4 | 5 | undefined>(existing?.stress);
  const [error, setError] = useState<string>();
  const [isSaving, setIsSaving] = useState(false);

  const dayDate = new Date(`${day}T12:00:00`);
  const dayLabel = Number.isNaN(dayDate.getTime())
    ? day
    : formatLocalDate(dayDate.getTime(), { weekday: "short", day: "numeric", month: "short" });

  const save = () => {
    if (isSaving) return;
    const patch: DailyInputPatch = {};
    const trimmedSteps = stepsText.trim();
    const trimmedSleep = sleepText.trim();

    if (trimmedSteps.length > 0) {
      const parsed = Number(trimmedSteps.replace(/,/g, ""));
      if (!Number.isFinite(parsed) || parsed < 0 || parsed > 150_000) {
        setError("Steps should be between 0 and 150,000.");
        haptic.warning();
        return;
      }
      patch.steps = Math.round(parsed);
    }

    if (trimmedSleep.length > 0) {
      const parsed = Number(trimmedSleep.replace(",", "."));
      if (!Number.isFinite(parsed) || parsed < 0 || parsed > 24) {
        setError("Sleep should be between 0 and 24 hours.");
        haptic.warning();
        return;
      }
      patch.sleepHours = Math.round(parsed * 10) / 10;
    }

    if (stress !== undefined) {
      patch.stress = stress;
    }

    if (patch.steps === undefined && patch.sleepHours === undefined && patch.stress === undefined) {
      setError("Enter steps, sleep hours, or a stress rating.");
      haptic.warning();
      return;
    }

    setIsSaving(true);
    try {
      upsertManualDailyInput(day, patch);
      trackEvent("daily_input_logged", {
        source: "manual",
        has_steps: patch.steps !== undefined,
        has_sleep: patch.sleepHours !== undefined,
        has_stress: patch.stress !== undefined,
      });
      haptic.success();
      Toast.show({ text: "Saved for " + dayLabel, variant: "success" });
      onClose();
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <View style={styles.form}>
      <View style={styles.head}>
        <Text variant="title2" accessibilityRole="header">
          {`Adjust ${dayLabel}`}
        </Text>
        <Text variant="caption" tone="textSecondary">
          Manual steps and sleep override Health Connect for this day.
        </Text>
      </View>

      <TextInput
        label="Steps (optional)"
        value={stepsText}
        onChangeText={(text) => {
          setStepsText(text);
          if (error) setError(undefined);
        }}
        keyboardType="number-pad"
        placeholder="e.g., 8500"
      />

      <TextInput
        label="Sleep hours (optional)"
        value={sleepText}
        onChangeText={(text) => {
          setSleepText(text);
          if (error) setError(undefined);
        }}
        keyboardType="decimal-pad"
        placeholder="e.g., 7.5"
      />

      <View style={styles.stressBlock}>
        <Text variant="caption" weight="700" tone="textSecondary">
          Stress today (optional)
        </Text>
        <View style={styles.chips}>
          {STRESS_LEVELS.map((level) => (
            <Chip
              key={level}
              label={STRESS_LABELS[level]}
              selected={stress === level}
              onPress={() => {
                setStress((prev) => (prev === level ? undefined : level));
                if (error) setError(undefined);
              }}
            />
          ))}
        </View>
      </View>

      {error ? (
        <Text variant="caption" tone="danger">
          {error}
        </Text>
      ) : null}

      <Button size="lg" disabled={isSaving} onPress={save}>
        Save
      </Button>
    </View>
  );
}

/** Quiet fallback sheet for overriding a day's steps/sleep or logging 1–5 stress. */
export default function DailyInputsSheet({ visible, day, onClose }: Props) {
  return (
    <ModalSheet visible={visible} onClose={onClose}>
      <DailyInputsForm key={day} day={day} onClose={onClose} />
    </ModalSheet>
  );
}

const styles = StyleSheet.create({
  form: { gap: space.md },
  head: { gap: 2 },
  stressBlock: { gap: space.xs },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: space.xs },
});
