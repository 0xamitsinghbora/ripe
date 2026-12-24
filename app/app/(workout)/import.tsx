import { useLocalSearchParams, useRouter } from "expo-router";
import { CheckCircle2Icon, MinusIcon, PlusIcon, ShieldAlertIcon, Trash2Icon } from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import { Keyboard, StyleSheet, View } from "react-native";
import Button from "@/components/ui/Button";
import { ScreenMain, ScreenMainScrollView } from "@/components/ui/screen/ScreenMain";
import Surface from "@/components/ui/Surface";
import Switch from "@/components/ui/Switch";
import Text from "@/components/ui/Text";
import TextInput from "@/components/ui/TextInput";
import { Toast } from "@/components/ui/Toast";
import { useWorkoutImport } from "@/lib/workout/useWorkoutImport";
import { platformLabel, resolveShareInput } from "@/lib/share/shareIntake";
import { consumeInstagramWatchResult } from "@/lib/share/instagramWatchHandoff";
import { instagramEmbedUrl } from "@/shared/share/instagramEmbed";
import { normalizeInputUrl } from "@/shared/share/shareUrl";
import safeGoBack from "@/lib/ui/safeGoBack";
import { space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import type { WorkoutAuditFlag } from "@/shared/planning/workoutAudit";

/** Import a shared workout (YouTube Shorts, IG Reels, web, text, screenshot), flag issues, customize, and save/suggest in Train. */
export default function ImportWorkoutScreen() {
  const router = useRouter();
  const { color } = useColors();
  const params = useLocalSearchParams<{ url?: string; text?: string }>();
  const {
    state,
    check,
    loadWatchedWorkout,
    applyFix,
    applyAllFixes,
    updateTitle,
    updateExerciseSets,
    removeExercise,
    saveCurrentRoutine,
  } = useWorkoutImport();
  const [link, setLink] = useState(params.url ?? "");
  const [caption, setCaption] = useState((params.text ?? "").replace(/\s*\|\s*/g, "\n"));
  const [wantsCaption, setWantsCaption] = useState(Boolean(params.text));
  const [includeInSuggestions, setIncludeInSuggestions] = useState(true);

  const isLoading = state.status === "loading";
  const needsInput = state.status === "needs_input";
  const showsCaption = wantsCaption || needsInput;
  const linkInfo = link ? resolveShareInput({ url: link }) : null;

  const autoChecked = useRef(false);
  useEffect(() => {
    if (autoChecked.current) return;
    const preloaded = consumeInstagramWatchResult("workout", params.url);
    if (preloaded?.kind === "workout") {
      autoChecked.current = true;
      loadWatchedWorkout({
        platform: preloaded.platform,
        canonicalUrl: preloaded.canonicalUrl,
        sourceBasis: preloaded.sourceBasis,
        workout: preloaded.workout,
        generatedByModel: preloaded.generatedByModel,
      });
      return;
    }
    if (params.url && !params.text) {
      autoChecked.current = true;
      void check({ url: params.url });
    }
  }, [params.url, params.text, check, loadWatchedWorkout]);

  const runCheck = () => {
    Keyboard.dismiss();
    const url = normalizeInputUrl(link) ?? undefined;
    const rawText = caption.trim() || undefined;
    if (!url && !rawText) {
      Toast.show({ text: "Paste a workout link or exercise list.", variant: "error" });
      return;
    }
    if (url && !rawText) {
      const ig = instagramEmbedUrl(url);
      if (ig) {
        router.replace({ pathname: "/app/(share)/intake", params: { url: ig.canonicalUrl } });
        return;
      }
    }
    void check({ url, rawText });
  };

  const handleSave = () => {
    const saved = saveCurrentRoutine({ includeInSuggestions });
    if (!saved) return;
    Toast.show({
      text: includeInSuggestions ? "Saved & suggested in Train" : `Saved "${saved.title}"`,
      variant: "success",
    });
    safeGoBack(router, "/app/(tabs)/workout");
  };

  const flagTone = (flag: WorkoutAuditFlag) =>
    flag.severity === "high" ? "danger" : flag.severity === "caution" ? "warning" : "textSecondary";

  const hasAutoFixes =
    state.status === "done" && state.audit.flags.some((f) => f.suggestedFix && f.exerciseIndex !== undefined);

  return (
    <ScreenMain testID="screen-workout-import" edges={["bottom"]} style={styles.screen}>
      <ScreenMainScrollView hasStickyFooter safeAreaProps={{ edges: ["left", "right"], style: styles.content }}>
        <View style={styles.group}>
          {linkInfo?.canonicalUrl ? (
            <Text variant="caption" tone="textSecondary">
              {`Source: ${platformLabel(linkInfo.platform)}`}
            </Text>
          ) : null}
          <TextInput
            value={link}
            onChangeText={setLink}
            label="Workout link"
            placeholder="Paste a YouTube Short, Reel, or web link"
            autoCapitalize="none"
            autoCorrect={false}
          />
          {showsCaption ? (
            <TextInput
              multiline
              value={caption}
              onChangeText={setCaption}
              label="Caption or exercises"
              placeholder={"Squat 3x10\nPush-Up 3x12\nInverted Row 3x10"}
              textAlignVertical="top"
              style={styles.caption}
            />
          ) : (
            <Button
              variant="text"
              size="sm"
              onPress={() => {
                setWantsCaption(true);
              }}
            >
              Paste the caption or exercises instead
            </Button>
          )}
          <View style={styles.actions}>
            <Button variant={state.status === "done" ? "secondary" : "primary"} disabled={isLoading} onPress={runCheck}>
              {isLoading ? "Checking…" : state.status === "done" ? "Check again" : "Check workout"}
            </Button>
          </View>
        </View>

        {needsInput ? (
          <Surface style={styles.card}>
            <Text weight="700">Need a bit more info</Text>
            <Text tone="textSecondary">{state.reason}</Text>
          </Surface>
        ) : null}

        {state.status === "error" ? (
          <Surface style={styles.card}>
            <Text tone="danger" weight="600">
              {state.message}
            </Text>
          </Surface>
        ) : null}

        {state.status === "done" ? (
          <View style={styles.results}>
            <Surface style={styles.card}>
              <View style={styles.inline}>
                {state.audit.verdict === "good_fit" ? (
                  <CheckCircle2Icon size={20} color={color("success")} />
                ) : (
                  <ShieldAlertIcon
                    size={20}
                    color={color(state.audit.verdict === "skip_or_caution" ? "danger" : "warning")}
                  />
                )}
                <Text variant="headline">
                  {state.audit.verdict === "good_fit"
                    ? "Solid for you"
                    : state.audit.verdict === "modify"
                      ? "Customize before saving"
                      : "Caution flagged"}
                </Text>
              </View>
              <Text tone="textSecondary">{state.audit.summary}</Text>
              <Text variant="caption" tone="textSecondary" numeric>
                {`${state.audit.totalWorkingSets} sets · ~${state.audit.estimatedMinutes} min${
                  state.sourceBasis === "youtube_video"
                    ? " · Watched YouTube video"
                    : state.sourceBasis === "instagram_video"
                      ? " · Watched Instagram Reel"
                      : state.sourceBasis === "instagram_carousel"
                        ? " · Read Instagram post"
                        : ""
                }`}
              </Text>
              {state.platform === "instagram" ? (
                <Button
                  variant="text"
                  size="sm"
                  onPress={() => {
                    router.replace({
                      pathname: "/app/(mealPlan)/import",
                      params: {
                        ...(state.canonicalUrl ? { url: state.canonicalUrl } : {}),
                        ...(caption.trim() ? { text: caption.trim() } : {}),
                      },
                    });
                  }}
                >
                  Open as recipe
                </Button>
              ) : null}
              {hasAutoFixes ? (
                <Button variant="secondary" size="sm" onPress={applyAllFixes}>
                  Make it fit me (apply all fixes)
                </Button>
              ) : null}
            </Surface>

            {state.audit.flags.length > 0 ? (
              <View style={styles.group}>
                <Text variant="overline" tone="textSecondary">
                  Checks & issues
                </Text>
                {state.audit.flags.map((flag) => (
                  <Surface key={flag.id} style={styles.card}>
                    <Text weight="700" tone={flagTone(flag)}>
                      {flag.title}
                    </Text>
                    <Text variant="subhead" tone="textSecondary">
                      {flag.explanation}
                    </Text>
                    {flag.suggestedFix ? (
                      <Button
                        variant="secondary"
                        size="sm"
                        onPress={() => {
                          applyFix(flag);
                        }}
                      >
                        {flag.suggestedFix.type === "swap"
                          ? `Swap for ${flag.suggestedFix.exerciseName}`
                          : flag.suggestedFix.type === "trim_sets"
                            ? `Trim to ${flag.suggestedFix.targetSets} sets`
                            : `Set rest to ${flag.suggestedFix.restSeconds}s`}
                      </Button>
                    ) : null}
                  </Surface>
                ))}
              </View>
            ) : null}

            <View style={styles.group}>
              <TextInput
                value={state.workout.title}
                onChangeText={updateTitle}
                label="Routine name"
                placeholder="Name this workout"
              />
              {state.workout.exercises.map((ex, i) => (
                <Surface key={`${ex.rawName}-${i}`} style={styles.exerciseRow}>
                  <View style={styles.exerciseText}>
                    <Text weight="600">{ex.rawName}</Text>
                    <Text variant="caption" tone="textSecondary" numeric>
                      {`${ex.sets} × ${ex.reps}${ex.restSeconds ? ` · ${ex.restSeconds}s rest` : ""}`}
                    </Text>
                  </View>
                  <View style={styles.steppers}>
                    <Button
                      variant="text"
                      size="sm"
                      accessibilityLabel={`Fewer sets for ${ex.rawName}`}
                      onPress={() => {
                        updateExerciseSets(i, -1);
                      }}
                    >
                      <MinusIcon size={16} color={color("textSecondary")} />
                    </Button>
                    <Button
                      variant="text"
                      size="sm"
                      accessibilityLabel={`More sets for ${ex.rawName}`}
                      onPress={() => {
                        updateExerciseSets(i, 1);
                      }}
                    >
                      <PlusIcon size={16} color={color("textSecondary")} />
                    </Button>
                    <Button
                      variant="text"
                      size="sm"
                      accessibilityLabel={`Remove ${ex.rawName}`}
                      onPress={() => {
                        removeExercise(i);
                      }}
                    >
                      <Trash2Icon size={16} color={color("textSecondary")} />
                    </Button>
                  </View>
                </Surface>
              ))}
            </View>

            <Surface style={styles.toggleRow}>
              <View style={styles.toggleText}>
                <Text weight="600">Suggest in Train</Text>
                <Text variant="caption" tone="textSecondary">
                  Keep this saved workout surfaced on your Train tab.
                </Text>
              </View>
              <Switch value={includeInSuggestions} onValueChange={setIncludeInSuggestions} />
            </Surface>
          </View>
        ) : null}
      </ScreenMainScrollView>
      {state.status === "done" && state.workout.exercises.length > 0 ? (
        <View style={styles.footer}>
          <Button size="lg" onPress={handleSave}>
            Save routine
          </Button>
        </View>
      ) : null}
    </ScreenMain>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, paddingHorizontal: 0 },
  content: { paddingTop: space.sm, gap: space["2xl"] },
  group: { gap: space.md },
  caption: { minHeight: 88 },
  actions: { gap: space.sm },
  inline: { flexDirection: "row", alignItems: "center", gap: space.xs },
  card: { gap: space.xs },
  results: { gap: space.xl },
  exerciseRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: space.sm },
  exerciseText: { flex: 1, gap: space.xs },
  steppers: { flexDirection: "row", alignItems: "center", gap: space.xs },
  toggleRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: space.md },
  toggleText: { flex: 1, gap: 2 },
  footer: { paddingHorizontal: space.lg, paddingTop: space.sm, paddingBottom: space.md },
});
