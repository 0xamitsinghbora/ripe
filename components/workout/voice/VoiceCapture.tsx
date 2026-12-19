import { CloudOffIcon, Trash2Icon } from "lucide-react-native";
import { StyleSheet, TextInput, View } from "react-native";
import Button from "@/components/ui/Button";
import ListSection from "@/components/ui/ListSection";
import PressableScale from "@/components/ui/PressableScale";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import TileRow from "@/components/ui/TileRow";
import VoicePermissionBanner from "@/components/ui/VoicePermissionBanner";
import VoiceWave from "@/components/ui/VoiceWave";
import { fontFamilyFor } from "@/lib/ui/fonts";
import { radius, space, typeScale } from "@/lib/ui/tokens";
import useColorFamily from "@/lib/ui/useColorFamily";
import useColors from "@/lib/ui/useColors";
import type useVoiceLog from "@/lib/workout/useVoiceLog";
import formatElapsed from "@/lib/workout/utils/formatElapsed";

/** What you did, said or typed. The words stay editable before they are read. */
export default function VoiceCapture({ log }: { log: ReturnType<typeof useVoiceLog> }) {
  const { color } = useColors();
  const { data: dot } = useColorFamily("train");
  const { voice, transcript, queue, isOffline, isReading, unit } = log;
  const isEmpty = transcript.trim().length === 0;
  const status = isReading
    ? "Reading your sets…"
    : voice.isListening
      ? "Listening…"
      : isEmpty
        ? "Say what you did, or type it"
        : "Got it";

  return (
    <View style={styles.stack}>
      {queue.length > 0 && isEmpty && !voice.isListening ? (
        <ListSection title="Waiting from when you were offline">
          {queue.map((item) => (
            <View key={item.id} style={styles.waiting}>
              <View style={styles.flex}>
                <TileRow
                  family="train"
                  icon={CloudOffIcon}
                  title={item.transcript}
                  subtitle="Tap to review and save"
                  onPress={() => void log.read(item.transcript, item.id)}
                />
              </View>
              <PressableScale
                accessibilityRole="button"
                accessibilityLabel="Delete this one"
                onPress={() => {
                  log.forget(item.id);
                }}
                style={styles.remove}
              >
                <Trash2Icon size={18} color={color("textSecondary")} />
              </PressableScale>
            </View>
          ))}
        </ListSection>
      ) : null}

      <View style={styles.status}>
        <View style={[styles.dot, { backgroundColor: voice.isListening ? dot : color("textTertiary") }]} />
        <Text weight="700" accessibilityLiveRegion="polite" style={styles.flex}>
          {status}
        </Text>
        {voice.isListening ? (
          <Text variant="caption" tone="textSecondary" numeric>
            {formatElapsed(voice.elapsedSeconds)}
          </Text>
        ) : null}
      </View>

      <VoicePermissionBanner
        visible={voice.permissionDenied}
        message="Ripe needs the microphone to hear your workout. You can also type it."
        actionLabel="Open settings"
        onOpenSettings={voice.openAppSettings}
      />

      <TextInput
        value={transcript}
        onChangeText={log.setTranscript}
        multiline
        accessibilityLabel="What you did"
        placeholder={`Goblet squat, 3 sets of 8 at ${unit === "kg" ? 20 : 45}, then 12 push-ups`}
        placeholderTextColor={color("textTertiary")}
        cursorColor={color("text")}
        selectionColor={color("text", 0.2)}
        textAlignVertical="top"
        style={[styles.words, { color: color("text") }]}
      />
      <VoiceWave active={voice.isListening} />

      {isOffline ? (
        <Surface style={styles.offline}>
          <Text weight="700">{"You're offline"}</Text>
          <Text variant="caption" tone="textSecondary">
            Save it and read it later, or let the phone try now. Check the numbers if you do.
          </Text>
          <View style={styles.row}>
            <Button variant="secondary" onPress={log.readOffline} style={styles.flex}>
              Try now
            </Button>
            <Button onPress={log.saveForLater} style={styles.flex}>
              Save for later
            </Button>
          </View>
        </Surface>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: space.lg },
  flex: { flex: 1, minWidth: 0 },
  waiting: { flexDirection: "row", alignItems: "center" },
  remove: { width: 48, height: 48, alignItems: "center", justifyContent: "center" },
  status: { flexDirection: "row", alignItems: "center", gap: 10 },
  dot: { width: 10, height: 10, borderRadius: radius.full },
  words: {
    minHeight: 130,
    padding: 0,
    fontFamily: fontFamilyFor("text", 700),
    fontSize: typeScale.title2.fontSize,
    lineHeight: typeScale.title2.lineHeight + 4,
    includeFontPadding: false,
  },
  offline: { gap: space.sm },
  row: { flexDirection: "row", gap: space.sm, marginTop: space.xs },
});
