import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useRef } from "react";
import { StyleSheet } from "react-native";
import Button from "@/components/ui/Button";
import { ScreenFooter } from "@/components/ui/screen/ScreenFooter";
import { ScreenMain, ScreenMainScrollView } from "@/components/ui/screen/ScreenMain";
import VoiceCapture from "@/components/workout/voice/VoiceCapture";
import VoiceReview from "@/components/workout/voice/VoiceReview";
import { space } from "@/lib/ui/tokens";
import useVoiceLog from "@/lib/workout/useVoiceLog";
import { spokenSetCount } from "@/lib/workout/voiceReview";

/** TR-11: a workout said in one go. With `text` (from the capture bar) it starts at the review. */
export default function VoiceWorkoutLogScreen() {
  const router = useRouter();
  const log = useVoiceLog();
  const { text: typed } = useLocalSearchParams<{ text?: string }>();
  const { voice, transcript, workout, read, queue } = log;
  const { toggle } = voice;
  const hasWaiting = queue.length > 0;

  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    if (typed) void read(typed);
    else if (!hasWaiting) void toggle("");
  }, [hasWaiting, read, toggle, typed]);

  const leave = () => {
    voice.stop();
    if (router.canGoBack()) router.back();
    else router.replace("/app/(tabs)/workout");
  };
  const isEmpty = transcript.trim().length === 0;
  const count = workout ? spokenSetCount(workout) : 0;

  return (
    <ScreenMain edges={[]}>
      <ScreenMainScrollView
        safeAreaProps={{ edges: ["left", "right"] }}
        scrollViewProps={{ keyboardShouldPersistTaps: "handled" }}
      >
        {workout ? (
          <VoiceReview
            workout={workout}
            transcript={transcript}
            unit={log.unit}
            onChange={log.setWorkout}
            onEditWords={() => {
              log.setWorkout(null);
            }}
          />
        ) : (
          <VoiceCapture log={log} />
        )}
      </ScreenMainScrollView>
      <ScreenFooter style={styles.footer}>
        <Button size="lg" variant="secondary" onPress={leave} style={styles.cancel}>
          Cancel
        </Button>
        {workout ? (
          <Button
            size="lg"
            disabled={count === 0}
            onPress={() => {
              log.save();
              leave();
            }}
            style={styles.main}
          >
            {count === 1 ? "Add 1 set" : `Add ${count} sets`}
          </Button>
        ) : isEmpty && !voice.isListening ? (
          <Button size="lg" onPress={() => void toggle("")} style={styles.main}>
            Start talking
          </Button>
        ) : (
          <Button size="lg" disabled={isEmpty || log.isReading} onPress={() => void read(transcript)} style={styles.main}>
            {log.isReading ? "Reading…" : "Done"}
          </Button>
        )}
      </ScreenFooter>
    </ScreenMain>
  );
}

const styles = StyleSheet.create({
  footer: { flexDirection: "row", gap: space.sm },
  cancel: { flex: 1 },
  main: { flex: 2 },
});
