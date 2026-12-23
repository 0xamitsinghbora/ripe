import { ArrowUpIcon, MicIcon, SquareIcon } from "lucide-react-native";
import { useState } from "react";
import { StyleSheet, TextInput, View } from "react-native";
import PressableScale from "@/components/ui/PressableScale";
import VoicePermissionBanner from "@/components/ui/VoicePermissionBanner";
import { useVoiceInput } from "@/lib/meal/useVoiceInput";
import { fontFamilyFor } from "@/lib/ui/fonts";
import { radius, shadowFor, space, typeScale } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";

/** The capture bar's shape, for questions only: type or say one. */
export default function CoachComposer({ busy, onSend }: { busy: boolean; onSend: (text: string) => void }) {
  const { color, scheme } = useColors();
  const [draft, setDraft] = useState("");
  const voice = useVoiceInput(setDraft);
  const canSend = draft.trim().length > 0 && !busy;

  const send = () => {
    if (!canSend) return;
    voice.stop();
    onSend(draft);
    setDraft("");
  };

  return (
    <View style={styles.wrap}>
      <VoicePermissionBanner
        visible={voice.permissionDenied}
        message="Ripe needs the microphone to hear your question."
        actionLabel="Open settings"
        onOpenSettings={voice.openAppSettings}
      />
      <View style={[styles.pill, { backgroundColor: color("surface"), boxShadow: shadowFor("float", scheme) }]}>
        <TextInput
          value={draft}
          onChangeText={setDraft}
          accessibilityLabel="Ask the coach"
          placeholder={voice.isListening ? "Listening…" : "Ask anything"}
          placeholderTextColor={color("textTertiary")}
          cursorColor={color("text")} selectionColor={color("text", 0.2)}
          multiline
          maxLength={1000}
          style={[styles.input, { color: color("text") }]}
        />
        <PressableScale
          feedback="light"
          accessibilityRole="button"
          accessibilityLabel={voice.isListening ? "Stop listening" : "Say it"}
          onPress={() => void voice.toggle(draft)}
          style={styles.button}
        >
          {voice.isListening ? (
            <SquareIcon size={16} color={color("text")} fill={color("text")} />
          ) : (
            <MicIcon size={20} color={color("textSecondary")} />
          )}
        </PressableScale>
        <PressableScale
          feedback="light"
          disabled={!canSend}
          accessibilityRole="button"
          accessibilityLabel="Send"
          accessibilityState={{ disabled: !canSend }}
          onPress={send}
          style={[styles.button, { backgroundColor: color(canSend ? "accent" : "fill") }]}
        >
          <ArrowUpIcon size={18} strokeWidth={2.4} color={color(canSend ? "onAccent" : "textTertiary")} />
        </PressableScale>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: space.lg, paddingTop: space.sm, gap: space.sm },
  pill: { flexDirection: "row", alignItems: "flex-end", borderRadius: radius.xl, padding: space.xs, paddingStart: 18 },
  input: {
    flex: 1,
    minWidth: 0,
    minHeight: 44,
    maxHeight: 120,
    paddingVertical: 11,
    fontFamily: fontFamilyFor("text", 500),
    fontSize: typeScale.body.fontSize,
  },
  button: { width: 44, height: 44, borderRadius: radius.full, alignItems: "center", justifyContent: "center" },
});
