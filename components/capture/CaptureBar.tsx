import { useMemo, useState } from "react";
import { useRouter } from "expo-router";
import { ArrowUpIcon, CameraIcon, MicIcon, SquareIcon, type LucideIcon } from "lucide-react-native";
import { ActivityIndicator, StyleSheet, TextInput, View } from "react-native";
import PressableScale from "@/components/ui/PressableScale";
import useCaptureSend, { currentSlot } from "@/lib/capture/useCaptureSend";
import { useFrequentFoods } from "@/lib/db/hooks";
import { useVoiceInput } from "@/lib/meal/useVoiceInput";
import { fontFamilyFor } from "@/lib/ui/fonts";
import { radius, shadowFor, space, typeScale } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import CaptureSuggestions from "./CaptureSuggestions";

type Props = {
  placeholder: string;
  /** The Train tab: the mic records sets, and usual meals don't show. */
  training: boolean;
  focused: boolean;
  onFocusChange: (focused: boolean) => void;
};

/**
 * One place to log anything: type, snap or say a meal, a set, your weight,
 * water, or a question for the coach. `useCaptureSend` decides which it is.
 */
export default function CaptureBar({ placeholder, training, focused, onFocusChange }: Props) {
  const { color, scheme } = useColors();
  const router = useRouter();
  const [text, setText] = useState("");
  const { send, sending, logSuggestion } = useCaptureSend();
  const frequentFoods = useFrequentFoods(30);
  const frequentFoodNames = useMemo(() => frequentFoods.map((food) => food.item.name), [frequentFoods]);
  const voice = useVoiceInput(setText, { frequentFoodNames });
  const empty = text.trim().length === 0;

  const submit = async () => {
    voice.stop();
    if (await send(text)) setText("");
  };

  const iconButton = (Glyph: LucideIcon, label: string, onPress: () => void) => (
    <PressableScale
      feedback="light"
      disabled={sending}
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={styles.button}
    >
      <Glyph size={20} strokeWidth={2} color={color("textSecondary")} />
    </PressableScale>
  );

  return (
    <View>
      {focused && !training ? (
        <CaptureSuggestions
          query={text}
          slot={currentSlot()}
          onLog={(source) => {
            if (logSuggestion(source)) setText("");
          }}
        />
      ) : null}
      <View style={[styles.wrap, { backgroundColor: color("bg") }]}>
        <View style={[styles.pill, { backgroundColor: color("surface"), boxShadow: shadowFor("float", scheme) }]}>
          <TextInput
            testID="capture-input"
            accessibilityLabel="Log a meal, workout, weight or water, or ask a question"
            value={text}
            onChangeText={setText}
            placeholder={voice.isListening ? "Listening…" : placeholder}
            placeholderTextColor={color("textTertiary")}
            selectionColor={color("text")}
            numberOfLines={1}
            returnKeyType="send"
            submitBehavior="submit"
            editable={!sending}
            maxLength={500}
            onFocus={() => {
              onFocusChange(true);
            }}
            onBlur={() => {
              onFocusChange(false);
            }}
            onSubmitEditing={() => void submit()}
            style={[styles.input, { color: color("text") }]}
          />
          {iconButton(CameraIcon, "Snap a meal", () => {
            router.push("/app/(add)/camera");
          })}
          {iconButton(
            voice.isListening ? SquareIcon : MicIcon,
            voice.isListening ? "Stop listening" : "Say it",
            () => {
              if (training) router.push("/app/(workout)/voice-log");
              else void voice.toggle(text);
            },
          )}
          <PressableScale
            feedback="light"
            disabled={empty || sending}
            accessibilityRole="button"
            accessibilityLabel="Send"
            accessibilityState={{ disabled: empty || sending, busy: sending }}
            onPress={() => void submit()}
            style={[styles.button, { backgroundColor: color(empty ? "fill" : "accent") }]}
          >
            {sending ? (
              <ActivityIndicator size="small" color={color("onAccent")} />
            ) : (
              <ArrowUpIcon size={18} strokeWidth={2.4} color={color(empty ? "textTertiary" : "onAccent")} />
            )}
          </PressableScale>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: space.lg, paddingTop: space.sm, paddingBottom: 6 },
  pill: { flexDirection: "row", alignItems: "center", borderRadius: radius.full, padding: 4, paddingStart: 18 },
  input: {
    flex: 1,
    minWidth: 0,
    minHeight: 44,
    paddingVertical: 0,
    fontFamily: fontFamilyFor("text", 500),
    fontSize: typeScale.body.fontSize,
  },
  button: { width: 44, height: 44, borderRadius: radius.full, alignItems: "center", justifyContent: "center" },
});
