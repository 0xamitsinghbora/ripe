import { CalendarIcon } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import { cyclePhase } from "@/lib/body/cycle";
import { useCycleLog } from "@/lib/body/cycleStore";
import { useProfile } from "@/lib/db/hooks";
import { space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import type { SkinConcern } from "@/shared/domain";
import { skinCycleNote } from "@/shared/skin/skinCycle";

/**
 * Calm observational cycle note on the Skin Sense hub when cycle tracking is
 * enabled. Never claims causation or diagnoses hormonal conditions (FR-8).
 */
export default function SkinCycleCard({ concerns }: { concerns: readonly SkinConcern[] }) {
  const { color } = useColors();
  const cycle = useCycleLog();
  const profile = useProfile();

  if (!cycle.enabled) return null;
  const phase = cyclePhase(
    cycle.periods,
    Date.now(),
    profile.data?.menopauseStage,
    cycle.usualCycleDays,
  );
  const insight = skinCycleNote(phase, concerns);
  if (!insight) return null;

  return (
    <Surface padding="md" style={styles.card}>
      <View style={styles.row}>
        <CalendarIcon size={16} color={color("textSecondary")} style={styles.icon} />
        <View style={styles.flex}>
          <Text variant="caption" weight="700" tone="textSecondary">
            CYCLE NOTE · {insight.phaseLabel.toUpperCase()}
          </Text>
          <Text variant="caption" tone="textSecondary">
            {insight.note}
          </Text>
        </View>
      </View>
    </Surface>
  );
}

const styles = StyleSheet.create({
  card: { gap: space.xs },
  row: { flexDirection: "row", alignItems: "flex-start", gap: space.sm },
  icon: { marginTop: 2 },
  flex: { flex: 1, minWidth: 0, gap: 2 },
});
