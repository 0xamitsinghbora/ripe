import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { DumbbellIcon, RepeatIcon } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import EmptyState from "@/components/ui/EmptyState";
import { ScreenFooter, ScreenFooterButton } from "@/components/ui/screen/ScreenFooter";
import { ScreenMain, ScreenMainScrollView } from "@/components/ui/screen/ScreenMain";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import SessionStats from "@/components/workout/session/SessionStats";
import useStartWorkout from "@/components/workout/session/useStartWorkout";
import { useWorkoutSession } from "@/context/WorkoutSessionContext";
import { formatLocalDate } from "@/lib/units/temporal";
import useWeightUnit from "@/lib/units/useWeightUnit";
import { space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { EFFORTS, repeatRoutine, setText } from "@/lib/workout/sessionLog";
import { isSetLogged } from "@/lib/workout/sessionTypes";

/** One finished workout: every set, and a button to do it again. */
export default function WorkoutSessionScreen() {
  const router = useRouter();
  const { color } = useColors();
  const unit = useWeightUnit();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { workoutHistory } = useWorkoutSession();
  const { start, dialog } = useStartWorkout();
  const session = workoutHistory.find((s) => s.id === id);

  if (!session) {
    return (
      <ScreenMain edges={["left", "right", "bottom"]}>
        <EmptyState icon={DumbbellIcon} title="Workout not found" message="It's no longer on this phone." />
      </ScreenMain>
    );
  }

  const effort = EFFORTS.find((e) => e.rpe === session.rpe)?.label;
  return (
    <ScreenMain edges={[]}>
      <Stack.Screen options={{ title: session.title }} />
      <ScreenMainScrollView safeAreaProps={{ edges: ["left", "right"] }}>
        <View style={styles.stack}>
          <Text tone="textSecondary" numeric style={styles.when}>
            {formatLocalDate(new Date(session.startTime), { weekday: "long", day: "numeric", month: "long" })}
          </Text>
          <SessionStats session={session} />
          {session.exercises.map((ex) => {
            const done = ex.sets.filter(isSetLogged);
            if (done.length === 0) return null;
            return (
              <Surface key={ex.instanceId} style={styles.card}>
                <Text weight="700">{ex.exerciseName}</Text>
                {done.map((set, i) => (
                  <View key={set.id} style={[styles.set, { borderTopColor: color("border") }]}>
                    <Text variant="caption" tone="textSecondary" style={styles.number}>
                      {set.type === "warmup" ? "Warm-up" : `Set ${i + 1}`}
                    </Text>
                    <View style={styles.flex}>
                      <Text weight="600" numeric>
                        {setText(set, ex, unit)}
                      </Text>
                      {set.notes ? (
                        <Text variant="caption" tone="textSecondary">
                          {set.notes}
                        </Text>
                      ) : null}
                    </View>
                  </View>
                ))}
              </Surface>
            );
          })}
          {effort || session.notes ? (
            <Surface style={styles.card}>
              {effort ? <Text weight="600">{`It felt: ${effort.toLowerCase()}`}</Text> : null}
              {session.notes ? <Text tone="textSecondary">{session.notes}</Text> : null}
            </Surface>
          ) : null}
        </View>
      </ScreenMainScrollView>
      <ScreenFooter>
        <ScreenFooterButton
          size="lg"
          variant="secondary"
          icon={<RepeatIcon size={18} color={color("text")} />}
          onPress={() => {
            start({
              routine: repeatRoutine(session),
              onStarted: () => {
                router.navigate("/app/(tabs)/workout");
              },
            });
          }}
        >
          Do it again
        </ScreenFooterButton>
      </ScreenFooter>
      {dialog}
    </ScreenMain>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 14, paddingBottom: space.lg },
  when: { paddingHorizontal: space.xs },
  flex: { flex: 1, minWidth: 0, gap: 2 },
  card: { gap: space.sm },
  set: { flexDirection: "row", alignItems: "center", gap: space.md, borderTopWidth: 1, paddingTop: space.sm },
  number: { width: 60 },
});
