import { addDays } from "date-fns";
import { useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import Button from "@/components/ui/Button";
import Chip from "@/components/ui/Chip";
import ModalSheet from "@/components/ui/ModalSheet";
import SegmentedControl from "@/components/ui/SegmentedControl";
import Text from "@/components/ui/Text";
import { Toast } from "@/components/ui/Toast";
import { CYCLE_SYMPTOMS, dayKeyOf, FLOWS, type CycleSymptom, type Flow, type PeriodEntry } from "@/lib/body/cycle";
import { deletePeriod, logPeriod, setCycleTracking, useCycleLog } from "@/lib/body/cycleStore";
import { haptic } from "@/lib/ui/haptics";
import { space } from "@/lib/ui/tokens";
import { formatLocalDate } from "@/lib/units/temporal";
import { FLOW_LABELS, SYMPTOM_LABELS } from "./cycleCopy";

/** Default quick chips vs expanded 90-day lookback for PCOS / irregular cycles. */
const DAYS_BACK = 7;
const EXPANDED_DAYS_BACK = 90;

const dayLabel = (date: Date, i: number) =>
  i === 0 ? "Today" : i === 1 ? "Yesterday" : formatLocalDate(date, { weekday: "short", day: "numeric" });

function LogPeriodForm({ initial, onClose }: { initial?: PeriodEntry; onClose: () => void }) {
  const cycle = useCycleLog();
  const [days] = useState(() => {
    const today = new Date();
    return Array.from({ length: EXPANDED_DAYS_BACK }, (_, i) => addDays(today, -i));
  });
  const initialIndex = initial ? days.findIndex((d) => dayKeyOf(d) === initial.start) : -1;
  const [showEarlier, setShowEarlier] = useState(initialIndex >= DAYS_BACK);
  const shownDays = showEarlier ? days : days.slice(0, DAYS_BACK);
  const [start, setStart] = useState(initial?.start ?? dayKeyOf(days[0]));
  const [flow, setFlow] = useState<Flow>(initial?.flow ?? "medium");
  const [symptoms, setSymptoms] = useState<CycleSymptom[]>(initial?.symptoms ?? []);

  const save = () => {
    const wasEnabled = cycle.enabled;
    const previous = cycle.periods.find((p) => p.start === start);
    const movedFrom = initial && initial.start !== start ? initial : undefined;
    if (!wasEnabled) setCycleTracking(true);
    if (movedFrom) deletePeriod(movedFrom.start);
    logPeriod({ start, flow, ...(symptoms.length > 0 ? { symptoms } : {}) });
    haptic.success();
    onClose();
    Toast.show({
      text: initial ? "Period updated" : "Period saved",
      action: {
        label: "Undo",
        onPress: () => {
          if (previous) logPeriod(previous);
          else deletePeriod(start);
          if (movedFrom) logPeriod(movedFrom);
          if (!wasEnabled) setCycleTracking(false);
        },
      },
    });
  };

  return (
    <>
      <Text variant="title2" accessibilityRole="header">
        {initial ? "Edit period" : "Log period"}
      </Text>
      <ScrollView style={styles.scroll} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Text variant="caption" weight="700">
          It started
        </Text>
        <View style={styles.chips} accessibilityRole="radiogroup">
          {shownDays.map((date, i) => {
            const key = dayKeyOf(date);
            return (
              <Chip
                key={key}
                label={dayLabel(date, i)}
                selected={key === start}
                accessibilityRole="radio"
                onPress={() => {
                  setStart(key);
                }}
              />
            );
          })}
          {!showEarlier ? (
            <Chip
              label="Earlier"
              accessibilityRole="button"
              onPress={() => {
                setShowEarlier(true);
              }}
            />
          ) : null}
        </View>
        <Text variant="caption" weight="700">
          Flow
        </Text>
        <SegmentedControl
          options={FLOWS.map((f) => FLOW_LABELS[f])}
          selectedOption={FLOW_LABELS[flow]}
          onChange={(label) => {
            setFlow(FLOWS.find((f) => FLOW_LABELS[f] === label) ?? "medium");
          }}
        />
        <Text variant="caption" weight="700">
          Anything else? (optional)
        </Text>
        <View style={styles.chips}>
          {CYCLE_SYMPTOMS.map((s) => {
            const selected = symptoms.includes(s);
            return (
              <Chip
                key={s}
                label={SYMPTOM_LABELS[s]}
                selected={selected}
                onPress={() => {
                  setSymptoms((prev) => (selected ? prev.filter((x) => x !== s) : [...prev, s]));
                }}
              />
            );
          })}
        </View>
      </ScrollView>
      <Button size="lg" onPress={save}>
        Save
      </Button>
    </>
  );
}

export default function LogPeriodSheet({
  visible,
  initial,
  onClose,
}: {
  visible: boolean;
  initial?: PeriodEntry;
  onClose: () => void;
}) {
  // Fresh form on each open, kept mounted while it slides away.
  const [opened, setOpened] = useState(0);
  const [wasVisible, setWasVisible] = useState(visible);
  if (visible !== wasVisible) {
    setWasVisible(visible);
    if (visible) setOpened(opened + 1);
  }
  return (
    <ModalSheet visible={visible} onClose={onClose}>
      <LogPeriodForm key={opened} initial={initial} onClose={onClose} />
    </ModalSheet>
  );
}

const styles = StyleSheet.create({
  scroll: { flexGrow: 0, flexShrink: 1 },
  content: { gap: space.md, paddingBottom: space.xs },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
});
