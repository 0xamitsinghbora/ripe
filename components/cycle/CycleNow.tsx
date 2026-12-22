import { StyleSheet, View } from "react-native";
import { SUB_PHASE_LABELS } from "@/components/cycle/cycleCopy";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import {
  cycleHeadline,
  cycleSubPhase,
  cycleWaterNote,
  PERIOD_DAYS,
  type CyclePhase,
  type CycleTargetAdjustment,
} from "@/lib/body/cycle";
import { space } from "@/lib/ui/tokens";
import useColorFamily from "@/lib/ui/useColorFamily";
import useColors from "@/lib/ui/useColors";
import useWeightUnit from "@/lib/units/useWeightUnit";

const BAR = 14;
const TODAY = 22;

function adjustmentSummary(adj?: CycleTargetAdjustment): string | undefined {
  if (!adj) return undefined;
  const parts: string[] = [];
  if (adj.kcalDelta > 0) parts.push(`+${adj.kcalDelta} kcal`);
  if (adj.carbsDeltaG > 0) parts.push(`+${adj.carbsDeltaG} g carbs`);
  if (adj.fatDeltaG > 0) parts.push(`+${adj.fatDeltaG} g fat`);
  if (adj.waterMlDelta > 0) parts.push(`+${adj.waterMlDelta} ml water`);
  if (adj.ironMgDelta > 0) parts.push(`+${adj.ironMgDelta} mg iron`);
  return parts.length > 0 ? `Today: ${parts.join(" · ")}` : undefined;
}

/** Where today is: the day, phase, target shift, what comes next, and one bar a day. */
export default function CycleNow({
  phase,
  isPcos = false,
  adjustment,
}: {
  phase: CyclePhase;
  isPcos?: boolean;
  adjustment?: CycleTargetAdjustment;
}) {
  const { color } = useColors();
  const { data: period } = useColorFamily("protein");
  const note = cycleWaterNote(phase, useWeightUnit());
  const subPhase = cycleSubPhase(phase);
  const shiftNote = adjustmentSummary(adjustment);
  const days = Array.from({ length: Math.max(phase.length, phase.day) }, (_, i) => i + 1);
  return (
    <Surface style={styles.card}>
      <View>
        <Text variant="caption" weight="500" tone="textSecondary" numeric>
          {`Day ${phase.day} of about ${phase.length} · ${SUB_PHASE_LABELS[subPhase]}`}
        </Text>
        <Text variant="title2" weight="800" numeric>
          {cycleHeadline(phase)}
        </Text>
        {isPcos ? (
          <Text variant="caption" tone="textSecondary">
            Cycles with PCOS can vary — estimates adjust as you log more periods.
          </Text>
        ) : null}
      </View>
      <View style={[styles.strip, { gap: days.length > 45 ? 1 : 2 }]}>
        {days.map((day) => (
          <View
            key={day}
            style={[
              styles.bar,
              day === phase.day
                ? { height: TODAY, backgroundColor: color("text") }
                : { backgroundColor: day <= PERIOD_DAYS ? period : color("fill") },
            ]}
          />
        ))}
      </View>
      {shiftNote ? (
        <Text variant="caption" weight="600" tone="textSecondary" numeric>
          {shiftNote}
        </Text>
      ) : null}
      {note ? (
        <Text variant="caption" weight="500" tone="textSecondary">
          {note}
        </Text>
      ) : null}
    </Surface>
  );
}

const styles = StyleSheet.create({
  card: { gap: space.md },
  strip: { flexDirection: "row", alignItems: "flex-start", height: TODAY },
  bar: { flex: 1, height: BAR, borderRadius: BAR / 5 },
});
