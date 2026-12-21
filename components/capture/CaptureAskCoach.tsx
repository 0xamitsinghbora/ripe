import { ChevronRightIcon, MessageCircleIcon } from "lucide-react-native";
import { ScrollView, StyleSheet, View } from "react-native";
import Chip from "@/components/ui/Chip";
import PressableScale from "@/components/ui/PressableScale";
import Text from "@/components/ui/Text";
import { classifyCapture } from "@/lib/capture/classifyCapture";
import { coachPersona } from "@/lib/coach/persona";
import { useProfile } from "@/lib/db/hooks";
import { minTouch, radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";

type Props = {
  /** What's typed so far; it becomes the question. */
  text: string;
  disabled: boolean;
  /** Opens the coach with this question; empty just opens it. */
  onAsk: (question: string) => void;
};

/**
 * Right above the capture bar while typing: send the words to the coach instead
 * of logging them. Before anything is typed, questions to ask in one tap.
 */
export default function CaptureAskCoach({ text, disabled, onAsk }: Props) {
  const { color } = useColors();
  const { data } = useProfile();
  const typed = text.trim();
  const isQuestion = typed.length > 0 && classifyCapture(typed).kind === "question";
  const questions = typed ? [] : coachPersona(data, { now: new Date() }).suggestions.slice(0, 3);
  if (typed && !isQuestion) return null;
  return (
    <View style={[styles.wrap, { backgroundColor: color("bg") }]}>
      <PressableScale
        feedback="light"
        disabled={disabled}
        testID="capture-ask-coach"
        accessibilityRole="button"
        accessibilityLabel={typed ? `Ask coach: ${typed}` : "Ask coach"}
        onPress={() => {
          onAsk(typed);
        }}
        style={[styles.row, { backgroundColor: color("fill") }]}
      >
        <MessageCircleIcon size={18} strokeWidth={2} color={color("text")} />
        <Text weight="600" numberOfLines={1} style={styles.text}>
          {typed ? `Ask coach: “${typed}”` : "Ask your coach anything"}
        </Text>
        <ChevronRightIcon size={18} strokeWidth={2} color={color("textSecondary")} />
      </PressableScale>
      {questions.length > 0 ? (
        <ScrollView
          horizontal
          keyboardShouldPersistTaps="always"
          showsHorizontalScrollIndicator={false}
          style={styles.scroll}
          contentContainerStyle={styles.questions}
        >
          {questions.map((question) => (
            <Chip
              key={question.id}
              label={question.label}
              accessibilityRole="button"
              accessibilityLabel={`Ask coach: ${question.label}`}
              onPress={() => {
                onAsk(question.ask);
              }}
            />
          ))}
        </ScrollView>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: space.lg, paddingTop: space.sm },
  row: {
    minHeight: minTouch,
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    paddingHorizontal: space.lg,
    borderRadius: radius.full,
  },
  text: { flex: 1, minWidth: 0 },
  // Edge to edge, with room for the chips' shadows.
  scroll: { marginHorizontal: -space.lg },
  questions: { gap: space.sm, paddingHorizontal: space.lg, paddingVertical: space.sm },
});
