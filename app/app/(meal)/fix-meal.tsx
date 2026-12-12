import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { correctMeal } from "@/lib/meal/analyzeMeal";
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
import { useTranslation } from "@/lib/i18n";

export default function FixMealScreen() {
  const { t } = useTranslation();
  const { mealId } = useLocalSearchParams<{ mealId: string }>();
  const router = useRouter();
  const insets = useSafeArea();
  const [correction, setCorrection] = useState("");
  const voice = useVoiceInput(setCorrection);

  const handleCorrect = () => {
    if (!mealId || !correction.trim()) return;
    voice.stop();

    try {
      void correctMeal(mealId, correction);
      router.dismiss();
    } catch {
      Toast.show({
        text: t("errors.generic"),
        variant: "error",
      });
    }
  };

  return (
    <ScreenMain edges={[]}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior="padding"
        keyboardVerticalOffset={-insets.bottom + 16}
      >
        <SafeArea edges={["left", "right"]} style={{ paddingTop: 12 }}>
          <ScreenMainTitle
            title={t("meal.whatsWrong")}
            description={t("meal.fixHint")}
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

        <ScreenFooter style={{ boxShadow: "none" }}>
          <ScreenFooterButton
            onPress={handleCorrect}
            disabled={!correction.trim()}
          >
            {t("meal.update")}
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
