import { useEffect, useMemo, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import Button from "@/components/ui/Button";
import ModalSheet from "@/components/ui/ModalSheet";
import Text from "@/components/ui/Text";
import VoicePermissionBanner from "@/components/ui/VoicePermissionBanner";
import VoiceWave from "@/components/ui/VoiceWave";
import { useFrequentFoods } from "@/lib/db/hooks";
import { useVoiceInput } from "@/lib/meal/useVoiceInput";
import { radius, space } from "@/lib/ui/tokens";
import useColorFamily from "@/lib/ui/useColorFamily";
import useColors from "@/lib/ui/useColors";

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

type Props = {
  visible: boolean;
  onClose: () => void;
  /** The words to log, as the capture bar would. */
  onDone: (text: string) => void;
};

/**
 * Say a meal: listening starts as it opens, the words appear as they are
 * spoken, and Done logs them. Mount it only while it's needed: every mounted
 * voice hook hears the phone's one recogniser.
 */
export default function VoiceMealSheet({ visible, onClose, onDone }: Props) {
  const { color } = useColors();
  const { data: dot } = useColorFamily("protein");
  const [text, setText] = useState("");
  const frequentFoods = useFrequentFoods(30);
  const frequentFoodNames = useMemo(() => frequentFoods.map((food) => food.item.name), [frequentFoods]);
  const voice = useVoiceInput(setText, { frequentFoodNames });
  const started = useRef(false);

  const { toggle } = voice;
  useEffect(() => {
    if (!visible || started.current) return;
    started.current = true;
    void toggle("");
  }, [toggle, visible]);

  const close = () => {
    voice.stop();
    onClose();
  };
  const spoken = text.trim();
  const isEmpty = spoken.length === 0;

  return (
    <ModalSheet visible={visible} onClose={close} style={styles.sheet}>
      <View style={styles.status}>
        <View style={[styles.dot, { backgroundColor: voice.isListening ? dot : color("textTertiary") }]} />
        <Text weight="700" accessibilityLiveRegion="polite" style={styles.grow}>
          {voice.isListening ? "Listening…" : isEmpty ? "Didn't hear anything yet" : "Got it"}
        </Text>
        {voice.isListening ? (
          <Text variant="caption" tone="textSecondary" numeric>
            {clock(voice.elapsedSeconds)}
          </Text>
        ) : null}
      </View>

      {voice.permissionDenied ? (
        <VoicePermissionBanner
          visible
          message="Ripe needs the microphone to hear your meal."
          actionLabel="Open settings"
          onOpenSettings={voice.openAppSettings}
        />
      ) : (
        <Text variant="title1" weight="700" tone={isEmpty ? "textTertiary" : "text"} style={styles.transcript}>
          {isEmpty ? "Two idlis with sambar and a filter coffee" : spoken}
        </Text>
      )}
      {isEmpty && !voice.permissionDenied ? (
        <Text variant="subhead" tone="textSecondary">
          Or ask your coach: “What should I eat for dinner?”
        </Text>
      ) : null}

      <VoiceWave active={voice.isListening} />

      <View style={styles.buttons}>
        <Button size="lg" variant="secondary" onPress={close} style={styles.cancel}>
          Cancel
        </Button>
        {isEmpty && !voice.isListening ? (
          <Button size="lg" onPress={() => void toggle("")} style={styles.done}>
            Start talking
          </Button>
        ) : (
          <Button
            size="lg"
            disabled={isEmpty}
            onPress={() => {
              voice.stop();
              onDone(spoken);
            }}
            style={styles.done}
          >
            Done
          </Button>
        )}
      </View>
    </ModalSheet>
  );
}

const styles = StyleSheet.create({
  sheet: { gap: space.lg },
  status: { flexDirection: "row", alignItems: "center", gap: 10 },
  grow: { flex: 1 },
  dot: { width: 10, height: 10, borderRadius: radius.full },
  transcript: { minHeight: 96 },
  buttons: { flexDirection: "row", gap: 10 },
  cancel: { flex: 1 },
  done: { flex: 2 },
});
