import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { KeyboardAvoidingView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import CoachAvatar from "@/components/coach/CoachAvatar";
import CoachBubble, { CoachTyping } from "@/components/coach/CoachBubble";
import CoachComposer from "@/components/coach/CoachComposer";
import Button from "@/components/ui/Button";
import Chip from "@/components/ui/Chip";
import ModalHeader from "@/components/ui/ModalHeader";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import { Toast } from "@/components/ui/Toast";
import { useAuthSession } from "@/lib/auth/authClient";
import { firstNameOf } from "@/lib/coach/intro";
import { coachPersona } from "@/lib/coach/persona";
import useCoachChat from "@/lib/coach/useCoachChat";
import { wantsPause } from "@/lib/coach/wantsPause";
import { useMealsOfDay, useProfile } from "@/lib/db/hooks";
import { calculateDayTotals } from "@/lib/nutrition/calculateDayTotals";
import { isPlanPaused } from "@/lib/plans/pauseActions";
import { useNotificationSettings } from "@/lib/notifications/notifications";
import { dayOf } from "@/lib/progress/streaks";
import { haptic } from "@/lib/ui/haptics";
import safeGoBack from "@/lib/ui/safeGoBack";
import { gutter, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { dayRollover } from "@/shared/domain";

/**
 * TD-18: a conversation, and nothing else. Today's notes live on Today.
 * Questions go to the model with the user's profile, plan and today's logs;
 * the thread stays on the phone.
 */
export default function CoachScreen() {
  const { color } = useColors();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { data, targets } = useProfile();
  const settings = useNotificationSettings();
  const session = useAuthSession();
  const now = new Date();
  const meals = useMealsOfDay(dayOf(now.getTime(), dayRollover(data)));
  const eaten = calculateDayTotals(meals).macros;
  const persona = coachPersona(data, {
    tone: settings.nudgeTone,
    now,
    firstName: firstNameOf(session?.user),
    day: { mealCount: meals.length, kcalLeft: targets.calories - eaten.calories, proteinLeft: targets.protein - eaten.protein },
  });
  const { thread, pending, error, upgradeRequired, ask, retry, clear, undoClear, followUps } = useCoachChat();
  const isEmpty = thread.length === 0 && !pending;
  const scroll = useRef<ScrollView>(null);
  const [isPaused, setIsPaused] = useState(isPlanPaused);
  useFocusEffect(
    useCallback(() => {
      // Back from the pause screen, the plan may be paused now.
      setIsPaused(isPlanPaused());
    }, []),
  );
  const lastQuestion = thread.findLast((turn) => turn.role === "user")?.text ?? "";
  const offersPause = !pending && !isPaused && wantsPause(lastQuestion);

  // A question typed in the capture bar is asked as the screen opens, once.
  const { q } = useLocalSearchParams<{ q?: string }>();
  const asked = useRef(false);
  useEffect(() => {
    if (!q || asked.current) return;
    asked.current = true;
    void ask(q);
  }, [q, ask]);

  // The toast outlives the render it was made in; Undo must use the latest thread.
  const undo = useRef(undoClear);
  useEffect(() => {
    undo.current = undoClear;
  });

  const send = (text: string) => {
    if (!text.trim() || pending) return;
    haptic.selection();
    void ask(text);
  };

  const chips = isEmpty
    ? persona.suggestions.slice(0, 3)
    : followUps.map((text) => ({ id: text, label: text, ask: text }));

  return (
    <View style={[styles.grow, { backgroundColor: color("bg"), paddingTop: insets.top }]}>
      <View style={styles.header}>
        <ModalHeader
          title="Coach"
          onClose={() => {
            safeGoBack(router, "/app/(tabs)");
          }}
          right={
            thread.length > 0 ? (
              <Button
                variant="text"
                size="sm"
                accessibilityLabel="Clear chat"
                onPress={() => {
                  clear();
                  Toast.show({
                    text: "Chat cleared",
                    action: {
                      label: "Undo",
                      onPress: () => {
                        undo.current();
                      },
                    },
                  });
                }}
              >
                Clear
              </Button>
            ) : undefined
          }
        />
      </View>
      <KeyboardAvoidingView style={styles.grow} behavior="padding">
        <ScrollView
          ref={scroll}
          style={styles.grow}
          contentContainerStyle={styles.thread}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: false })}
        >
          {isEmpty ? (
            <>
              <CoachAvatar initial={persona.initial} portrait={persona.portrait} size={72} />
              <CoachBubble from="coach" text={persona.intro} />
            </>
          ) : null}
          {thread.map((turn, i) => (
            <CoachBubble key={`${turn.at}-${i}`} from={turn.role === "user" ? "user" : "coach"} text={turn.text} />
          ))}
          {pending ? <CoachTyping /> : null}
          {error && upgradeRequired ? (
            <Surface padding="lg" style={styles.card}>
              <Text variant="headline">Coach is part of Ripe Pro</Text>
              <Text variant="subhead" tone="textSecondary">
                {error}
              </Text>
              <Button
                onPress={() => {
                  router.push({ pathname: "/app/(settings)/pro", params: { reason: "quota", feature: "coach" } });
                }}
              >
                See Pro
              </Button>
            </Surface>
          ) : error ? (
            <View style={styles.error} accessibilityRole="alert">
              <Text variant="subhead" tone="textSecondary" style={styles.errorText}>
                {error}
              </Text>
              <Button variant="text" size="sm" onPress={retry}>
                Try again
              </Button>
            </View>
          ) : null}
          {offersPause ? (
            <Button
              variant="secondary"
              style={styles.pause}
              onPress={() => {
                router.push("/app/(settings)/pause");
              }}
            >
              Pause my plan
            </Button>
          ) : null}
          {chips.length > 0 && !error ? (
            <View style={styles.chips}>
              {chips.map((chip) => (
                <Chip
                  key={chip.id}
                  label={chip.label}
                  accessibilityRole="button"
                  onPress={() => {
                    send(chip.ask);
                  }}
                />
              ))}
            </View>
          ) : null}
        </ScrollView>
        <View style={{ paddingBottom: Math.max(insets.bottom, space.sm) }}>
          <CoachComposer busy={pending} onSend={send} />
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1 },
  header: { paddingHorizontal: gutter, paddingTop: space.sm },
  // Messages sit at the bottom, next to where the thumb is.
  thread: { flexGrow: 1, justifyContent: "flex-end", paddingHorizontal: gutter, paddingVertical: space.md, gap: space.md },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  card: { gap: space.md },
  pause: { alignSelf: "flex-start" },
  error: { flexDirection: "row", alignItems: "center", gap: space.sm },
  errorText: { flexShrink: 1 },
});
