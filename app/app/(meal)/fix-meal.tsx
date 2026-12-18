import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { correctMeal } from "@/lib/meal/analyzeMeal";
import { handleAuthRequiredError } from "@/lib/auth/authModalBus";
import { getPaywallGateReason } from "@/lib/pricing/entitlementStore";
import { mealConfig } from "@/lib/meal/config";
import { useVoiceInput } from "@/lib/meal/useVoiceInput";
import VoiceInputButton from "@/components/meal/VoiceInputButton";
import { ScreenMain, ScreenMainTitle } from "@/components/ui/screen/ScreenMain";
import {
  ScreenFooter,
  ScreenFooterButton,
} from "@/components/ui/screen/ScreenFooter";
import TextInput from "@/components/ui/TextInput";
import { Toast } from "@/components/ui/Toast";
import { KeyboardAvoidingView } from "react-native-keyboard-controller";
import SafeArea, { useSafeArea } from "@/components/ui/SafeArea";
import { space } from "@/lib/ui/tokens";

export default function FixMealScreen() {
  const { mealId } = useLocalSearchParams<{ mealId: string }>();
  const router = useRouter();
  const insets = useSafeArea();
  const [correction, setCorrection] = useState("");
  const voice = useVoiceInput(setCorrection);

  const handleCorrect = () => {
    if (!mealId || !correction.trim()) return;
    voice.stop();

    void correctMeal(mealId, correction).catch((error: unknown) => {
      if (handleAuthRequiredError(error, "Sign in to refine meal results with AI.")) return;
      if (getPaywallGateReason(error)) {
        Toast.show({
          text: error instanceof Error ? error.message : "Free AI limit reached.",
          variant: "error",
        });
        router.push({ pathname: "/app/(settings)/pro", params: { reason: "quota" } });
        return;
      }
      Toast.show({
        text: "Something went wrong. Please try again.",
        variant: "error",
      });
    });
    router.dismiss();
  };

  return (
    <ScreenMain edges={[]}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior="padding"
        keyboardVerticalOffset={-insets.bottom + 16}
      >
        <SafeArea edges={["left", "right"]} style={{ paddingTop: space.md }}>
          <ScreenMainTitle
            title="What's wrong?"
            description="Describe the fix in plain words — Ripe re-analyses the meal."
          />
          <TextInput
            placeholder={'e.g. "It\'s tofu, not chicken" or "rice is 200 g"'}
            value={correction}
            onChangeText={setCorrection}
            multiline
            maxLength={mealConfig.maxUserInputLength}
          />
          <View style={styles.voiceRow}>
            <VoiceInputButton
              isListening={voice.isListening}
              onPress={() => void voice.toggle(correction)}
            />
          </View>
        </SafeArea>

        <ScreenFooter shadow={false}>
          <ScreenFooterButton
            onPress={handleCorrect}
            disabled={!correction.trim()}
          >
            Update
          </ScreenFooterButton>
        </ScreenFooter>
      </KeyboardAvoidingView>
    </ScreenMain>
  );
}

const styles = StyleSheet.create({
  voiceRow: {
    marginTop: 10,
  },
});

// A crash on this screen shows a retry instead of taking the app down.
export { default as ErrorBoundary } from "@/components/errors/ScreenErrorBoundary";
