import { useRouter } from "expo-router";
import { CheckIcon, ChevronRightIcon, DumbbellIcon } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import Button from "@/components/ui/Button";
import IconTile from "@/components/ui/IconTile";
import PressableScale from "@/components/ui/PressableScale";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import { useWorkoutSession } from "@/context/WorkoutSessionContext";
import { space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { dayTitle } from "@/lib/workout/dayRoutine";
import usePlanRoutines from "@/lib/workout/usePlanRoutines";

/**
 * Today's session from the workout plan: start it, or go back to the one
 * running. Nothing on a rest day or without a plan. `first` introduces the
 * plan's first session to someone who hasn't logged anything yet.
 */
export default function HomeWorkoutCard({ first = false }: { first?: boolean }) {
  const router = useRouter();
  const { color } = useColors();
  const { plan, routines, today } = usePlanRoutines();
  const { activeSession, startWorkout, resumeWorkout } = useWorkoutSession();
  const up = routines.at(0);
  const day = plan?.days[today.index];
  if (!up || !day || (today.rest && !activeSession && !first)) return null;

  const title = first ? `First workout: ${dayTitle(day.name)}` : today.done ? `Done today: ${dayTitle(day.name)}` : `Today: ${dayTitle(day.name)}`;
  // The count first: a long focus ("Chest, Back, Shoulders & Arms") is what gets cut.
  const detail = [`${day.exercises.length} exercises`, day.focus].filter(Boolean).join(" · ");

  return (
    <Surface padding="none" style={styles.card}>
      <PressableScale
        scaleTo={0.99}
        accessibilityRole="button"
        accessibilityLabel={`${title}, ${detail}`}
        accessibilityHint="Opens Train"
        onPress={() => {
          router.navigate("/app/(tabs)/workout");
        }}
        style={styles.body}
      >
        <IconTile family="train" icon={today.done ? CheckIcon : DumbbellIcon} size={48} />
        <View style={styles.text}>
          <Text weight="700" numberOfLines={2}>
            {title}
          </Text>
          <Text variant="caption" tone="textSecondary" numeric numberOfLines={1}>
            {detail}
          </Text>
        </View>
        {first || (today.done && !activeSession) ? (
          <ChevronRightIcon size={16} color={color("textTertiary")} />
        ) : null}
      </PressableScale>
      {activeSession ? (
        <Button size="sm" onPress={resumeWorkout}>
          Resume
        </Button>
      ) : first || today.done ? null : (
        <Button
          size="sm"
          accessibilityLabel={`Start ${dayTitle(day.name)}`}
          onPress={() => {
            startWorkout(up.routine);
          }}
        >
          Start
        </Button>
      )}
    </Surface>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: "row", alignItems: "center", gap: space.md, padding: 14 },
  body: { flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: space.md },
  text: { flex: 1, minWidth: 0, gap: 2 },
});
