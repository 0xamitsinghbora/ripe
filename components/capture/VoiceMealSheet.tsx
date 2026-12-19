import { useEffect, useMemo, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import Button from "@/components/ui/Button";
import ModalSheet from "@/components/ui/ModalSheet";
import Text from "@/components/ui/Text";
import VoicePermissionBanner from "@/components/ui/VoicePermissionBanner";
import { useFrequentFoods } from "@/lib/db/hooks";
import { useVoiceInput } from "@/lib/meal/useVoiceInput";
import { radius, space } from "@/lib/ui/tokens";
import useColorFamily from "@/lib/ui/useColorFamily";
import useColors from "@/lib/ui/useColors";

/** Resting heights of the waveform's bars. */
const BARS = [10, 18, 30, 22, 36, 16, 28, 12, 24, 34, 14, 20, 8];
const BAR_MS = 420;

function WaveBar({ height, index, moving }: { height: number; index: number; moving: boolean }) {
  const { color } = useColors();
  const scale = useSharedValue(1);
  useEffect(() => {
    if (moving) {
      scale.set(
        withDelay(index * 60, withRepeat(withTiming(0.35, { duration: BAR_MS, easing: Easing.inOut(Easing.quad) }), -1, true)),
      );
    } else {
      cancelAnimation(scale);
      scale.set(withTiming(0.35, { duration: 150 }));
    }
    return () => {
      cancelAnimation(scale);
    };
  }, [index, moving, scale]);
  const style = useAnimatedStyle(() => ({ transform: [{ scaleY: scale.get() }] }));
  return <Animated.View style={[styles.bar, { height, backgroundColor: color("text") }, style]} />;
}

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
  const reduceMotion = useReducedMotion();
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

      <View style={styles.wave} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        {BARS.map((height, i) => (
          <WaveBar key={i} height={height} index={i} moving={voice.isListening && !reduceMotion} />
        ))}
      </View>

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
  wave: { height: 40, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 4 },
  bar: { width: 5, borderRadius: radius.full },
  buttons: { flexDirection: "row", gap: 10 },
  cancel: { flex: 1 },
  done: { flex: 2 },
});
