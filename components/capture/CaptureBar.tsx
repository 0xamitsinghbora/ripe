import { useEffect, useRef, useState } from "react";
import { useRouter } from "expo-router";
import { ArrowUpIcon, CameraIcon, MicIcon, PlusIcon, XIcon, type LucideIcon } from "lucide-react-native";
import { ActivityIndicator, StyleSheet, TextInput, View } from "react-native";
import LogPeriodSheet from "@/components/cycle/LogPeriodSheet";
import Button from "@/components/ui/Button";
import PressableScale from "@/components/ui/PressableScale";
import { onCaptureRequest } from "@/lib/capture/captureBus";
import type { HintSet } from "@/lib/capture/hints";
import useCaptureHint from "@/lib/capture/useCaptureHint";
import useCaptureSend from "@/lib/capture/useCaptureSend";
import { currentSlot } from "@/lib/meal/mealLogged";
import { fontFamilyFor } from "@/lib/ui/fonts";
import { radius, shadowFor, space, typeScale } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import useLargeText from "@/lib/ui/useLargeText";
import CaptureAskCoach from "./CaptureAskCoach";
import CaptureSuggestions from "./CaptureSuggestions";
import VoiceMealSheet from "./VoiceMealSheet";

/** The voice sheet slides away before it is unmounted. */
const SHEET_EXIT_MS = 300;

type Props = {
  /** Which examples the empty bar shows. */
  hints: HintSet;
  /** The Train tab: the mic records sets, and usual meals don't show. */
  training: boolean;
  focused: boolean;
  onFocusChange: (focused: boolean) => void;
};

/**
 * One place to log anything: type, snap or say a meal, a set, your weight,
 * water, or a question for the coach. `useCaptureSend` decides which it is.
 */
export default function CaptureBar({ hints, training, focused, onFocusChange }: Props) {
  const { color, scheme } = useColors();
  const router = useRouter();
  const [text, setText] = useState("");
  const [mealOnly, setMealOnly] = useState(false);
  const [periodOpen, setPeriodOpen] = useState(false);
  const { send, sending, logSuggestion, askCoach } = useCaptureSend({
    onOpenPeriod: () => {
      setPeriodOpen(true);
    },
  });
  const inputRef = useRef<TextInput>(null);
  const [voice, setVoice] = useState<"closed" | "open" | "closing">("closed");
  const isLarge = useLargeText();
  const [showsWays, setShowsWays] = useState(false);
  const empty = text.trim().length === 0;
  const hint = useCaptureHint(hints, focused || text.length > 0);

  const submit = async (line = text) => {
    if (await send(line)) setText("");
  };

  useEffect(
    () =>
      onCaptureRequest((request) => {
        if (request === "type") {
          setMealOnly(true);
          inputRef.current?.focus();
        } else {
          setVoice("open");
        }
      }),
    [],
  );

  useEffect(() => {
    if (voice !== "closing") return;
    const timer = setTimeout(() => {
      setVoice("closed");
    }, SHEET_EXIT_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [voice]);

  const snap = () => {
    setShowsWays(false);
    router.push("/app/(add)/camera");
  };
  const say = () => {
    setShowsWays(false);
    if (training) router.push("/app/(workout)/voice-log");
    else setVoice("open");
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
      {focused && !mealOnly ? (
        <CaptureAskCoach
          text={text}
          disabled={sending}
          onAsk={(question) => {
            askCoach(question);
            setText("");
          }}
        />
      ) : null}
      <View style={[styles.wrap, { backgroundColor: color("bg") }]}>
        {isLarge && showsWays ? (
          <View style={styles.ways}>
            <Button variant="secondary" size="lg" onPress={snap}>
              Snap a meal
            </Button>
            <Button variant="secondary" size="lg" onPress={say}>
              Say it
            </Button>
          </View>
        ) : null}
        <View style={[styles.pill, { backgroundColor: color("surface"), boxShadow: shadowFor("float", scheme) }]}>
          <TextInput
            ref={inputRef}
            testID="capture-input"
            accessibilityLabel="Log a meal, workout, weight or water, or ask a question"
            value={text}
            onChangeText={setText}
            placeholder={hint}
            placeholderTextColor={color("textTertiary")}
            cursorColor={color("text")} selectionColor={color("text", 0.2)}
            numberOfLines={1}
            returnKeyType="send"
            submitBehavior="submit"
            editable={!sending}
            maxLength={500}
            onFocus={() => {
              onFocusChange(true);
            }}
            onBlur={() => {
              setMealOnly(false);
              onFocusChange(false);
            }}
            onSubmitEditing={() => void submit()}
            style={[styles.input, { color: color("text") }]}
          />
          {empty ? (
            isLarge ? (
              iconButton(showsWays ? XIcon : PlusIcon, showsWays ? "Hide other ways to log" : "Other ways to log", () => {
                setShowsWays(!showsWays);
              })
            ) : (
              <>
                {iconButton(CameraIcon, "Snap a meal", snap)}
                {iconButton(MicIcon, "Say it", say)}
              </>
            )
          ) : null}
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
      {voice === "closed" ? null : (
        <VoiceMealSheet
          visible={voice === "open"}
          onClose={() => {
            setVoice("closing");
          }}
          onDone={(spoken) => {
            setVoice("closing");
            // In the bar while it logs, so the words are still there if it fails.
            setText(spoken);
            void submit(spoken);
          }}
        />
      )}
      <LogPeriodSheet
        visible={periodOpen}
        onClose={() => {
          setPeriodOpen(false);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: space.lg, paddingTop: space.sm, paddingBottom: 6 },
  ways: { gap: space.sm, paddingBottom: space.sm },
  pill: { flexDirection: "row", alignItems: "center", borderRadius: radius.full, padding: space.xs, paddingStart: 18 },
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
