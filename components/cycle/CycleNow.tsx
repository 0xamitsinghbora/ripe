import { StyleSheet, View } from "react-native";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import { cycleHeadline, cycleWaterNote, PERIOD_DAYS, type CyclePhase } from "@/lib/body/cycle";
import { space } from "@/lib/ui/tokens";
import useColorFamily from "@/lib/ui/useColorFamily";
import useColors from "@/lib/ui/useColors";
import useWeightUnit from "@/lib/units/useWeightUnit";

const BAR = 14;
const TODAY = 22;

/** Where today is: the day, what comes next, and one bar a day. */
export default function CycleNow({ phase, isPcos = false }: { phase: CyclePhase; isPcos?: boolean }) {
  const { color } = useColors();
  const { data: period } = useColorFamily("protein");
  const note = cycleWaterNote(phase, useWeightUnit());
  const days = Array.from({ length: Math.max(phase.length, phase.day) }, (_, i) => i + 1);
  return (
    <Surface style={styles.card}>
      <View>
        <Text variant="caption" weight="500" tone="textSecondary" numeric>
          {`Day ${phase.day} of about ${phase.length}`}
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
