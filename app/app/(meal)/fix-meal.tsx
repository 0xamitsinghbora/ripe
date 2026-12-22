import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import KeyboardFill from "@/components/ui/KeyboardFill";
import CorrectionCard from "@/components/meal/CorrectionCard";
import VoiceInputButton from "@/components/meal/VoiceInputButton";
import Button from "@/components/ui/Button";
import Chip from "@/components/ui/Chip";
import Text from "@/components/ui/Text";
import TextInput from "@/components/ui/TextInput";
import { Toast } from "@/components/ui/Toast";
import { ScreenFooter } from "@/components/ui/screen/ScreenFooter";
import { ScreenMain, ScreenMainScrollView } from "@/components/ui/screen/ScreenMain";
import { handleAuthRequiredError } from "@/lib/auth/authModalBus";
import { useMeal, useProfile } from "@/lib/db/hooks";
import { applyCorrection, previewCorrection, type CorrectionPreview } from "@/lib/meal/analyzeMeal";
import { mealConfig } from "@/lib/meal/config";
import { mealTypeLabel } from "@/lib/meal/mealTypes";
import { useVoiceInput } from "@/lib/meal/useVoiceInput";
import { getPaywallGateReason } from "@/lib/pricing/entitlementStore";
import { haptic } from "@/lib/ui/haptics";
import safeGoBack from "@/lib/ui/safeGoBack";
import { space } from "@/lib/ui/tokens";
import logError from "@/lib/utils/logError";
import { dayRollover } from "@/shared/domain";

const STARTERS = ["Bigger portion", "Smaller portion", "Made with ghee", "Wrong food", "Add something"];
const NO_GHEE_MEAL_RE = /\b(?:chai|tea|coffee|biscuits?|cookies?|milk|shake|lassi|juice|water|soda|banana|apple|orange|fruit)\b/i;

/** TD-12: say what's different, see what would change, then keep it or not. */
export default function FixMealScreen() {
  const { mealId } = useLocalSearchParams<{ mealId: string }>();
  const router = useRouter();
  const meal = useMeal(mealId);
  const rollover = dayRollover(useProfile().data);
  const slot = mealTypeLabel(meal?.mealType ?? "snack", rollover).toLowerCase();
  const [text, setText] = useState("");
  const [preview, setPreview] = useState<CorrectionPreview>();
  const [isWorking, setIsWorking] = useState(false);

  /** New words make an old preview wrong, so it goes. */
  const change = (next: string) => {
    setText(next);
    setPreview(undefined);
  };
  const voice = useVoiceInput(change);

  const showPreview = async () => {
    const correction = text.trim();
    if (!mealId || !correction || isWorking) return;
    voice.stop();
    setIsWorking(true);
    try {
      const result = await previewCorrection(mealId, correction);
      if (!result || result.diff.rows.length === 0) {
        Toast.show({ text: "That wouldn't change anything. Say which food, and how much." });
        return;
      }
      setPreview(result);
    } catch (error) {
      if (handleAuthRequiredError(error, "Sign in to fix meals by describing them.")) return;
      if (getPaywallGateReason(error)) {
        router.push({ pathname: "/app/(settings)/pro", params: { reason: "quota" } });
        return;
      }
      logError("Preview correction error", error);
      Toast.show({ text: "Couldn't work that out. Check your connection and try again.", variant: "error" });
    } finally {
      setIsWorking(false);
    }
  };

  return (
    <ScreenMain edges={[]}>
      <Stack.Screen options={{ title: `Fix ${slot}` }} />
      <KeyboardFill>
        <ScreenMainScrollView safeAreaProps={{ edges: ["left", "right"] }}>
          <View style={styles.stack}>
            <Text variant="subhead" tone="textSecondary">
              {"Tell us what's different. We'll update the foods."}
            </Text>
            <View style={styles.chips}>
              {(meal?.name && NO_GHEE_MEAL_RE.test(meal.name)
                ? STARTERS.filter((s) => s !== "Made with ghee")
                : STARTERS
              ).map((starter) => (
                <Chip
                  key={starter}
                  label={starter}
                  accessibilityRole="button"
                  onPress={() => {
                    change(text.trim() ? `${text.trim()}, ${starter.toLowerCase()} ` : `${starter} `);
                  }}
                />
              ))}
            </View>
            <TextInput
              placeholder={'e.g. "It\'s tofu, not paneer" or "rice was 200 g"'}
              accessibilityLabel="What's different"
              value={text}
              onChangeText={change}
              multiline
              maxLength={mealConfig.maxUserInputLength}
            />
            <VoiceInputButton label="Say it instead" isListening={voice.isListening} onPress={() => void voice.toggle(text)} />
            {preview ? <CorrectionCard diff={preview.diff} /> : null}
          </View>
        </ScreenMainScrollView>

        <ScreenFooter shadow={false}>
          <View style={[styles.grow, styles.actions]}>
            {preview ? (
              <Button
                size="lg"
                onPress={() => {
                  applyCorrection(mealId, preview);
                  haptic.success();
                  safeGoBack(router);
                }}
              >
                {`Update ${slot}`}
              </Button>
            ) : (
              <Button size="lg" disabled={!text.trim() || isWorking} onPress={() => void showPreview()}>
                {isWorking ? "Working it out…" : "Preview changes"}
              </Button>
            )}
            <Button
              variant="text"
              onPress={() => {
                safeGoBack(router);
              }}
            >
              Keep it as it was
            </Button>
          </View>
        </ScreenFooter>
      </KeyboardFill>
    </ScreenMain>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1 },
  stack: { gap: 14 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  actions: { gap: space.xs },
});

// A crash on this screen shows a retry instead of taking the app down.
export { default as ErrorBoundary } from "@/components/errors/ScreenErrorBoundary";
