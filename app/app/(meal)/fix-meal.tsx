import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { correctMeal } from "@/lib/meal/analyzeMeal";
import { mealConfig } from "@/lib/meal/config";
import { ScreenMain, ScreenMainTitle } from "@/components/ui/screen/ScreenMain";
import {
  ScreenHeader,
  ScreenHeaderBackButton,
  ScreenHeaderTitle,
} from "@/components/ui/screen/ScreenHeader";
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

  const handleCorrect = () => {
    if (!mealId || !correction.trim()) return;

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
        <ScreenHeader>
          <ScreenHeaderBackButton />
          <ScreenHeaderTitle revealOnScroll title={t("meal.fixResults")} />
        </ScreenHeader>

        <SafeArea edges={["left", "right"]}>
          <ScreenMainTitle
            title={t("meal.whatsWrong")}
            description={t("meal.fixHint")}
          />
          <TextInput
            placeholder={'e.g. "It\'s tofu, not chicken" or "rice is 200 g"'}
            value={correction}
            onChangeText={setCorrection}
            multiline
            autoFocus
            maxLength={mealConfig.maxUserInputLength}
          />
        </SafeArea>

        <ScreenFooter style={{ boxShadow: [] }}>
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
