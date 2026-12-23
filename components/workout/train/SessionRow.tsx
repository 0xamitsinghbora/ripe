import { ChevronRightIcon, DumbbellIcon } from "lucide-react-native";
import { useRouter } from "expo-router";
import { StyleSheet, View } from "react-native";
import IconTile from "@/components/ui/IconTile";
import PressableRow from "@/components/ui/PressableRow";
import Text from "@/components/ui/Text";
import useWeightUnit from "@/lib/units/useWeightUnit";
import { formatLocalDate } from "@/lib/units/temporal";
import { space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import type { WorkoutSession } from "@/lib/workout/sessionTypes";
import { workoutHighlight } from "@/lib/workout/workoutHighlight";

type Props = {
  session: WorkoutSession;
  history: readonly WorkoutSession[];
  /** Precomputed short highlight label when rendered in a list (`workoutHighlightMap`). */
  highlight?: string | null;
};

/** One past workout: its name, when and how long, and the best thing about it. */
export default function SessionRow({ session, history, highlight: precomputed }: Props) {
  const router = useRouter();
  const { color } = useColors();
  const unit = useWeightUnit();
  const highlight = precomputed !== undefined ? (precomputed ?? undefined) : workoutHighlight(session, history, unit)?.short;
  const when = `${formatLocalDate(new Date(session.startTime), { weekday: "short", day: "numeric", month: "short" })} · ${Math.max(1, Math.round(session.durationSeconds / 60))} min`;
  return (
    <PressableRow
      accessibilityRole="button"
      accessibilityLabel={[session.title, when, highlight].filter(Boolean).join(", ")}
      onPress={() => {
        router.push({ pathname: "/app/(workout)/session", params: { id: session.id } });
      }}
      style={styles.row}
    >
      <IconTile family="train" icon={DumbbellIcon} size={40} />
      <View style={styles.text}>
        <Text weight="600" numberOfLines={2}>
          {session.title}
        </Text>
        <Text variant="caption" tone="textSecondary" numeric>
          {when}
        </Text>
        {highlight ? (
          <Text variant="caption" weight="700" numeric>
            {highlight}
          </Text>
        ) : null}
      </View>
      <ChevronRightIcon size={18} color={color("textTertiary")} />
    </PressableRow>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: 64, flexDirection: "row", alignItems: "center", gap: space.md, padding: space.md, paddingEnd: space.lg },
  text: { flex: 1, minWidth: 0, gap: 2 },
});
