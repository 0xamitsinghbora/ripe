import { CheckIcon, StarIcon } from "lucide-react-native";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import Button from "@/components/ui/Button";
import FullScreenModal from "@/components/ui/FullScreenModal";
import IconTile from "@/components/ui/IconTile";
import { ScreenMainScrollView } from "@/components/ui/screen/ScreenMain";
import SegmentedControl from "@/components/ui/SegmentedControl";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import TextInput from "@/components/ui/TextInput";
import Title from "@/components/ui/Title";
import { useWorkoutSession } from "@/context/WorkoutSessionContext";
import useWeightUnit from "@/lib/units/useWeightUnit";
import { space } from "@/lib/ui/tokens";
import { EFFORTS } from "@/lib/workout/sessionLog";
import type { WorkoutSession } from "@/lib/workout/sessionTypes";
import { workoutHighlight } from "@/lib/workout/workoutHighlight";
import SessionStats from "./SessionStats";

/** TR-12: the workout is saved. One true thing about it, and how hard it was. */
export default function WorkoutCompletedModal() {
  const { completedCelebration, setCompletedCelebration } = useWorkoutSession();
  const close = () => {
    setCompletedCelebration(null);
  };
  return (
    <FullScreenModal modalVisible={completedCelebration !== null} setModalVisible={close}>
      {completedCelebration ? (
        <Done key={completedCelebration.id} session={completedCelebration} onClose={close} />
      ) : null}
    </FullScreenModal>
  );
}

function Done({ session, onClose }: { session: WorkoutSession; onClose: () => void }) {
  const unit = useWeightUnit();
  const { workoutHistory, updateFinished } = useWorkoutSession();
  const [effort, setEffort] = useState("");
  const [note, setNote] = useState(session.notes ?? "");
  const [isNoting, setIsNoting] = useState(false);
  const highlight = workoutHighlight(session, workoutHistory, unit);

  const save = () => {
    const rpe = EFFORTS.find((e) => e.label === effort)?.rpe;
    const notes = note.trim();
    if (rpe !== undefined || notes !== (session.notes ?? "")) {
      updateFinished(session.id, { ...(rpe === undefined ? {} : { rpe }), notes: notes || undefined });
    }
    onClose();
  };

  return (
    <View style={styles.flex}>
      <ScreenMainScrollView scrollViewProps={{ style: styles.scroll }} safeAreaProps={{ edges: ["left", "right"] }}>
        <View style={styles.body}>
          <IconTile family="train" icon={CheckIcon} size={64} />
          <Title size="question">{`${session.title}, done`}</Title>
          <SessionStats session={session} />
          {highlight ? (
            <Surface style={styles.highlight}>
              <IconTile family="carbs" icon={StarIcon} size={40} />
              <View style={styles.text}>
                <Text weight="700">{highlight.title}</Text>
                {highlight.detail ? (
                  <Text variant="caption" tone="textSecondary">
                    {highlight.detail}
                  </Text>
                ) : null}
              </View>
            </Surface>
          ) : null}
          <View style={styles.effort}>
            <Text weight="700">How hard was it?</Text>
            <SegmentedControl
              size="md"
              options={EFFORTS.map((e) => e.label)}
              selectedOption={effort}
              onChange={setEffort}
            />
          </View>
          {isNoting ? (
            <TextInput
              label="Note"
              value={note}
              onChangeText={setNote}
              autoFocus
              multiline
              placeholder="e.g. left knee felt fine this time"
            />
          ) : null}
        </View>
      </ScreenMainScrollView>
      <View style={styles.footer}>
        <Button size="lg" onPress={save}>
          Done
        </Button>
        {isNoting ? null : (
          <Button
            variant="text"
            onPress={() => {
              setIsNoting(true);
            }}
          >
            {note ? "Edit the note" : "Add a note"}
          </Button>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  // Out to the screen edges, so the cards' shadows aren't cut off.
  scroll: { flex: 1, marginHorizontal: -space.lg },
  body: { paddingTop: space["4xl"], gap: space.xl },
  highlight: { flexDirection: "row", alignItems: "center", gap: space.md },
  text: { flex: 1, minWidth: 0, gap: 2 },
  effort: { gap: space.md },
  footer: { gap: space.xs, paddingTop: space.sm },
});
