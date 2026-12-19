import { ArrowUpIcon, MicIcon, SquareIcon } from "lucide-react-native";
import { useCallback, useMemo, useState } from "react";
import { Keyboard, StyleSheet, TextInput, View } from "react-native";
import PressableScale from "@/components/ui/PressableScale";
import { Toast } from "@/components/ui/Toast";
import { useWorkoutSession } from "@/context/WorkoutSessionContext";
import { weightInUnit } from "@/lib/units/conversions";
import useWeightUnit from "@/lib/units/useWeightUnit";
import { fontFamilyFor } from "@/lib/ui/fonts";
import { haptic } from "@/lib/ui/haptics";
import { continuousCurve, radius, shadowFor, space, typeScale } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import type { WorkoutSessionExercise } from "@/lib/workout/sessionTypes";
import { useWorkoutVoiceInput } from "@/lib/workout/useWorkoutVoiceInput";
import { getVoiceExerciseAliases } from "@/lib/workout/voiceWorkoutStorage";
import { parseLiveSetShorthand } from "@/shared/planning";

/** Logs a set from a few words, said or typed: "25 kg 10", "incline 25 10". */
export default function SayASet({ exercise }: { exercise: WorkoutSessionExercise }) {
  const { color, scheme } = useColors();
  const unit = useWeightUnit();
  const { logVoiceShorthandSet } = useWorkoutSession();
  const [text, setText] = useState("");
  const { exerciseName } = exercise;
  const lastKg = exercise.sets.find((s) => s.weight > 0)?.weight;
  const lastWeight = lastKg ? weightInUnit(lastKg, unit) : undefined;

  const log = useCallback(
    (spoken: string) => {
      const parsed = parseLiveSetShorthand(spoken, {
        preferredUnit: unit,
        activeExerciseName: exerciseName,
        activeLastWeightInUnit: lastWeight,
        exerciseAliases: getVoiceExerciseAliases(),
      });
      if (!parsed) {
        Toast.show({ text: `Didn't catch the weight and reps. Try "25 ${unit}, 10"`, variant: "error" });
        return;
      }
      const result = logVoiceShorthandSet(parsed);
      if (!result) return;
      haptic.success();
      setText("");
      Keyboard.dismiss();
      Toast.show({
        text: `${result.exerciseName}: ${result.weightDisplay} ${result.unit} × ${result.reps}`,
        variant: "success",
      });
    },
    [exerciseName, lastWeight, logVoiceShorthandSet, unit],
  );
  const extraBiasingTerms = useMemo(() => [exerciseName], [exerciseName]);
  const voice = useWorkoutVoiceInput(setText, { continuous: false, extraBiasingTerms, onFinalTranscript: log });
  const listening = voice.isListening;

  return (
    <View style={[styles.bar, continuousCurve, { backgroundColor: color("surface"), boxShadow: shadowFor("card", scheme) }]}>
      <TextInput
        value={text}
        onChangeText={setText}
        onSubmitEditing={() => {
          if (text.trim()) log(text);
        }}
        returnKeyType="done"
        accessibilityLabel="Say or type a set"
        placeholder={listening ? "Listening…" : `Say or type a set: 25 ${unit}, 10`}
        placeholderTextColor={color("textTertiary")}
        cursorColor={color("text")} selectionColor={color("text", 0.2)}
        style={[styles.input, { color: color("text") }]}
      />
      {text.trim() && !listening ? (
        <PressableScale
          feedback="selection"
          accessibilityRole="button"
          accessibilityLabel="Log set"
          onPress={() => {
            log(text);
          }}
          style={[styles.button, { backgroundColor: color("accent") }]}
        >
          <ArrowUpIcon size={18} strokeWidth={2.4} color={color("onAccent")} />
        </PressableScale>
      ) : (
        <PressableScale
          feedback="selection"
          accessibilityRole="button"
          accessibilityLabel={listening ? "Stop listening" : "Say a set"}
          onPress={() => {
            void voice.toggle("");
          }}
          style={[styles.button, { backgroundColor: listening ? color("accent") : color("fill") }]}
        >
          {listening ? (
            <SquareIcon size={14} color={color("onAccent")} fill={color("onAccent")} />
          ) : (
            <MicIcon size={18} color={color("text")} />
          )}
        </PressableScale>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    minHeight: 56,
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    borderRadius: radius.lg,
    paddingStart: space.lg,
    paddingEnd: 6,
  },
  input: {
    flex: 1,
    minWidth: 0,
    paddingVertical: space.sm,
    fontFamily: fontFamilyFor("text", 500),
    fontSize: typeScale.callout.fontSize,
    includeFontPadding: false,
  },
  button: { width: 44, height: 44, borderRadius: radius.full, alignItems: "center", justifyContent: "center" },
});
