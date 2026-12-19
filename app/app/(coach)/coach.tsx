import { useEffect, useRef, useState } from "react";
import { ScrollView, StyleSheet, TextInput, View } from "react-native";
import { KeyboardAvoidingView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useLocalSearchParams, useRouter } from "expo-router";
import safeGoBack from "@/lib/ui/safeGoBack";
import Animated, {
  FadeIn,
  FadeInDown,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import {
  ArrowUpIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  DropletIcon,
  DrumstickIcon,
  ListChecksIcon,
  type LucideIcon,
  PlusIcon,
  RotateCcwIcon,
  ScaleIcon,
  UtensilsIcon,
  XIcon,
} from "lucide-react-native";
import CoachAvatar from "@/components/coach/CoachAvatar";
import ErrorBanner from "@/components/ui/ErrorBanner";
import PressableScale from "@/components/ui/PressableScale";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import Title from "@/components/ui/Title";
import useCoachNudges, { type CoachNudge, type CoachNudgeKind } from "@/lib/coach/nudges";
import { coachPersona, type CoachPersona } from "@/lib/coach/persona";
import useCoachChat from "@/lib/coach/useCoachChat";
import { useProfile } from "@/lib/db/hooks";
import { useNotificationSettings } from "@/lib/notifications/notifications";
import { fontFamilyFor } from "@/lib/ui/fonts";
import type { ColorName } from "@/lib/ui/getColor";
import { haptic } from "@/lib/ui/haptics";
import { continuousCurve, gutter, minTouch, radius, space, typeScale } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";

const NUDGE_META: Record<CoachNudgeKind, { icon: LucideIcon; tone: ColorName }> = {
  prep: { icon: ListChecksIcon, tone: "diet" },
  meal: { icon: UtensilsIcon, tone: "diet" },
  log: { icon: PlusIcon, tone: "diet" },
  protein: { icon: DrumstickIcon, tone: "workout" },
  water: { icon: DropletIcon, tone: "sleep" },
  weigh: { icon: ScaleIcon, tone: "recovery" },
};

/**
 * The coach: who they are, today's notes (prep for tomorrow, the next meal,
 * water, protein...), then the conversation. Questions go to the model with
 * the user's profile, plan and today's logs; the thread stays on the phone.
 */
export default function CoachScreen() {
  const { color } = useColors();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const profile = useProfile();
  const settings = useNotificationSettings();
  const persona = coachPersona(profile.data, {
    tone: settings.nudgeTone,
    hour: new Date().getHours(),
  });
  const { nudges, dismiss } = useCoachNudges();
  const { thread, pending, error, upgradeRequired, ask, retry, clear } = useCoachChat();
  const [draft, setDraft] = useState("");
  const scroll = useRef<ScrollView>(null);

  // New turns land at the bottom: follow them.
  useEffect(() => {
    // Opening with no conversation starts at the top: the notes come first.
    if (thread.length === 0 && !pending) return;
    const id = setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 50);
    return () => {
      clearTimeout(id);
    };
  }, [thread.length, pending, error]);

  // A question typed in the capture bar is asked as the screen opens, once.
  const { q } = useLocalSearchParams<{ q?: string }>();
  const asked = useRef(false);
  useEffect(() => {
    if (!q || asked.current) return;
    asked.current = true;
    void ask(q);
  }, [q, ask]);

  const send = (text: string) => {
    if (!text.trim() || pending) return;
    haptic.selection();
    setDraft("");
    void ask(text);
  };

  const runAction = (nudge: CoachNudge) => {
    const action = nudge.action;
    if (!action) return;
    if ("ask" in action) {
      send(action.ask);
      return;
    }
    router.push(action.href);
  };

  const close = () => {
    safeGoBack(router, "/app/(tabs)");
  };

  return (
    <View style={[styles.screen, { backgroundColor: color("bg"), paddingTop: insets.top }]}>
      <View style={styles.header}>
        <PressableScale
          feedback="light"
          accessibilityRole="button"
          accessibilityLabel="Close"
          onPress={close}
          style={[
            styles.iconBtn,
            { backgroundColor: color("surface"), borderColor: color("border", 0.65) },
          ]}
        >
          <ChevronDownIcon size={22} color={color("text")} />
        </PressableScale>
        <CoachIdentity persona={persona} thinking={pending} avatarSize={44} />
        {thread.length > 0 ? (
          <PressableScale
            feedback="light"
            accessibilityRole="button"
            accessibilityLabel="Clear chat"
            onPress={() => {
              haptic.selection();
              clear();
            }}
            style={[
              styles.iconBtn,
              { backgroundColor: color("surface"), borderColor: color("border", 0.65) },
            ]}
          >
            <RotateCcwIcon size={18} color={color("textSecondary")} />
          </PressableScale>
        ) : null}
      </View>

      <KeyboardAvoidingView style={styles.flex} behavior="padding" keyboardVerticalOffset={0}>
        <ScrollView
          ref={scroll}
          style={styles.flex}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Digital-twin coach intro and what they know about the user. */}
          <View style={styles.coachRow}>
            <Surface style={[styles.bubble, styles.coachBubble, styles.introCard]}>
              <View style={styles.introHeader}>
                <CoachIdentity persona={persona} thinking={pending} avatarSize={52} editorial />
              </View>
              <Text variant="body">{persona.intro}</Text>
              {persona.tags.length > 0 ? (
                <View style={styles.tagRow}>
                  {persona.tags.map((tag) => (
                    <View
                      key={tag}
                      style={[
                        styles.tagPill,
                        continuousCurve,
                        { backgroundColor: color("fill"), borderColor: color("border", 0.65) },
                      ]}
                    >
                      <Text variant="caption" tone="textSecondary">
                        {tag}
                      </Text>
                    </View>
                  ))}
                </View>
              ) : persona.specialty ? (
                <Text variant="caption" tone="textSecondary">
                  {persona.specialty}
                </Text>
              ) : null}
            </Surface>
          </View>

          {nudges.length > 0 ? (
            <View style={styles.nudges}>
              <Text variant="overline" tone="textSecondary">
                {"For you now".toUpperCase()}
              </Text>
              {nudges.map((nudge, i) => {
                const meta = NUDGE_META[nudge.kind];
                const Icon = meta.icon;
                const tint = color(meta.tone);
                return (
                  <Animated.View key={nudge.id} entering={FadeInDown.delay(i * 40)}>
                    <Surface style={styles.nudge}>
                      <View
                        style={[
                          styles.nudgeIcon,
                          continuousCurve,
                          { backgroundColor: color(meta.tone, 0.16) },
                        ]}
                      >
                        <Icon size={18} strokeWidth={2} color={tint} />
                      </View>
                      <View style={styles.nudgeBody}>
                        <Text variant="headline">{nudge.title}</Text>
                        <Text variant="subhead" tone="textSecondary">
                          {nudge.body}
                        </Text>
                        {nudge.action ? (
                          <PressableScale
                            feedback="selection"
                            accessibilityRole="button"
                            hitSlop={{ top: 12, bottom: 12, left: 8, right: 8 }}
                            onPress={() => {
                              runAction(nudge);
                            }}
                            style={styles.nudgeAction}
                          >
                            <Text variant="subhead" weight="600" color={tint}>
                              {nudge.action.label}
                            </Text>
                            <ChevronRightIcon size={16} strokeWidth={2.25} color={tint} />
                          </PressableScale>
                        ) : null}
                      </View>
                      <PressableScale
                        feedback="selection"
                        accessibilityRole="button"
                        accessibilityLabel="Dismiss"
                        hitSlop={8}
                        onPress={() => {
                          dismiss(nudge.id);
                        }}
                        style={styles.dismiss}
                      >
                        <XIcon size={16} color={color("textTertiary")} />
                      </PressableScale>
                    </Surface>
                  </Animated.View>
                );
              })}
            </View>
          ) : null}

          {thread.map((turn, i) =>
            turn.role === "user" ? (
              <Animated.View key={`${turn.at}-${i}`} entering={FadeIn} style={styles.userRow}>
                <View
                  style={[
                    styles.bubble,
                    styles.userBubble,
                    continuousCurve,
                    { backgroundColor: color("accent") },
                  ]}
                >
                  <Text variant="body" weight="500" style={{ color: color("onAccent") }}>
                    {turn.text}
                  </Text>
                </View>
              </Animated.View>
            ) : (
              <Animated.View key={`${turn.at}-${i}`} entering={FadeIn} style={styles.coachRow}>
                <Surface style={[styles.bubble, styles.coachBubble]}>
                  <Text variant="body" selectable>
                    {turn.text}
                  </Text>
                </Surface>
              </Animated.View>
            )
          )}

          {pending ? (
            <Animated.View entering={FadeIn} style={styles.coachRow}>
              <Surface style={[styles.bubble, styles.coachBubble]}>
                <View style={styles.typing}>
                  <Text variant="subhead" tone="textSecondary">
                    {`${persona.name} is typing`}
                  </Text>
                  <TypingDots />
                </View>
              </Surface>
            </Animated.View>
          ) : null}

          {error ? (
            <ErrorBanner
              message={error}
              actionLabel={upgradeRequired ? "Unlock Ripe Pro" : "Try again"}
              onAction={() => {
                if (upgradeRequired) {
                  router.push({ pathname: "/app/(settings)/pro", params: { reason: "quota", feature: "coach" } });
                } else {
                  retry();
                }
              }}
            />
          ) : null}

          {thread.length === 0 && !pending ? (
            <View style={styles.suggestions}>
              {persona.suggestions.map((suggestion) => (
                <PressableScale
                  key={suggestion.id}
                  feedback="selection"
                  accessibilityRole="button"
                  onPress={() => {
                    send(suggestion.ask);
                  }}
                  style={[
                    styles.chip,
                    continuousCurve,
                    { backgroundColor: color("surface"), borderColor: color("border", 0.65) },
                  ]}
                >
                  <Text variant="subhead">{suggestion.label}</Text>
                </PressableScale>
              ))}
            </View>
          ) : null}
        </ScrollView>

        <View
          style={[
            styles.composer,
            { paddingBottom: Math.max(insets.bottom, space.sm), borderTopColor: color("border", 0.65) },
          ]}
        >
          <View
            style={[
              styles.inputWrap,
              continuousCurve,
              { backgroundColor: color("surface"), borderColor: color("border", 0.65) },
            ]}
          >
            <TextInput
              value={draft}
              onChangeText={setDraft}
              placeholder={`Ask ${persona.name}…`}
              placeholderTextColor={color("textTertiary")}
              multiline
              maxLength={1000}
              style={[styles.input, { color: color("text"), fontFamily: fontFamilyFor("text", 400) }]}
            />
            <PressableScale
              feedback="light"
              accessibilityRole="button"
              accessibilityLabel="Send"
              disabled={!draft.trim() || pending}
              onPress={() => {
                send(draft);
              }}
              style={[
                styles.send,
                { backgroundColor: draft.trim() && !pending ? color("accent") : color("fill") },
              ]}
            >
              <ArrowUpIcon
                size={20}
                strokeWidth={2.5}
                color={draft.trim() && !pending ? color("onAccent") : color("textTertiary")}
              />
            </PressableScale>
          </View>
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

/** Three dots rising in turn: someone's typing. */
function TypingDots() {
  return (
    <View style={styles.dots}>
      {[0, 1, 2].map((i) => (
        <Dot key={i} delay={i * 150} />
      ))}
    </View>
  );
}

function Dot({ delay }: { delay: number }) {
  const { color } = useColors();
  const lift = useSharedValue(0);
  useEffect(() => {
    lift.value = withDelay(
      delay,
      withRepeat(withSequence(withTiming(-3, { duration: 250 }), withTiming(0, { duration: 250 }), withTiming(0, { duration: 300 })), -1)
    );
  }, [delay, lift]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateY: lift.value }] }));
  return <Animated.View style={[styles.dot, { backgroundColor: color("textTertiary") }, style]} />;
}

/** The coach's avatar beside their name and title. */
function CoachIdentity({
  persona,
  thinking,
  avatarSize,
  editorial = false,
}: {
  persona: Pick<CoachPersona, "initial" | "portrait" | "name" | "title">;
  thinking: boolean;
  avatarSize: number;
  editorial?: boolean;
}) {
  return (
    <>
      <CoachAvatar initial={persona.initial} portrait={persona.portrait} thinking={thinking} size={avatarSize} />
      <View style={styles.flex}>
        {editorial ? (
          <Title variant="title2" serif numberOfLines={1}>
            {persona.name}
          </Title>
        ) : (
          <Text variant="headline" numberOfLines={1}>
            {persona.name}
          </Text>
        )}
        <Text variant="caption" tone="textSecondary" numberOfLines={1}>
          {persona.title}
        </Text>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  typing: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
  },
  dots: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    paddingTop: 2,
  },
  dot: {
    width: 5,
    height: 5,
    borderRadius: radius.full,
  },
  screen: {
    flex: 1,
  },
  flex: {
    flex: 1,
    minWidth: 0,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    paddingHorizontal: gutter,
    paddingVertical: space.sm,
  },
  iconBtn: {
    width: minTouch - 6,
    height: minTouch - 6,
    borderRadius: radius.full,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: "center",
    justifyContent: "center",
  },
  content: {
    paddingHorizontal: gutter,
    paddingTop: space.sm,
    paddingBottom: space["2xl"],
    gap: space.md,
  },
  coachRow: {
    alignItems: "flex-start",
  },
  userRow: {
    alignItems: "flex-end",
  },
  bubble: {
    maxWidth: "86%",
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    gap: space.xs,
  },
  coachBubble: {
    borderRadius: radius.lg,
    borderTopLeftRadius: radius.sm,
  },
  introCard: {
    gap: space.sm,
  },
  introHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
  },
  tagRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: space.xs,
    marginTop: 2,
  },
  tagPill: {
    paddingHorizontal: space.sm,
    paddingVertical: 3,
    borderRadius: radius.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
  userBubble: {
    borderRadius: radius.lg,
    borderTopRightRadius: radius.sm,
  },
  nudges: {
    gap: space.sm,
    marginTop: space.sm,
  },
  nudge: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: space.md,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    borderRadius: radius.lg,
  },
  nudgeIcon: {
    width: 32,
    height: 32,
    borderRadius: radius.sm,
    alignItems: "center",
    justifyContent: "center",
  },
  nudgeBody: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  nudgeAction: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    marginTop: space.xs,
  },
  dismiss: {
    padding: space.xs,
  },
  suggestions: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: space.sm,
    marginTop: space.sm,
  },
  chip: {
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    borderRadius: radius.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
  composer: {
    paddingHorizontal: gutter,
    paddingTop: space.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: space.xs,
  },
  inputWrap: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: space.sm,
    borderRadius: radius.xl,
    borderWidth: StyleSheet.hairlineWidth,
    paddingLeft: space.lg,
    padding: space.xs,
  },
  input: {
    flex: 1,
    minHeight: 40,
    maxHeight: 120,
    fontSize: typeScale.body.fontSize,
    paddingVertical: space.sm,
  },
  send: {
    width: 40,
    height: 40,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
  },
});
