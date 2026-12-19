import { isQueuedTextMeal } from "@/lib/db/repositories/textMealQueueRepository";
import { useEffect, useMemo, useState } from "react";
import { Keyboard, Platform, StyleSheet, View } from "react-native";

import Button from "@/components/ui/Button";
import ModalSheet from "@/components/ui/ModalSheet";
import Text from "@/components/ui/Text";
import TextInput from "@/components/ui/TextInput";
import Title from "@/components/ui/Title";
import { Toast } from "@/components/ui/Toast";
import VoicePermissionBanner from "@/components/ui/VoicePermissionBanner";
import VoiceInputButton from "@/components/meal/VoiceInputButton";
import { useRouter } from "expo-router";
import { isOfflineError } from "@/lib/api/errors";
import { isAuthRequiredError } from "@/lib/auth/authHelpers";
import { openAuthSheet } from "@/lib/auth/authModalBus";
import { useFrequentFoods, useProfile } from "@/lib/db/hooks";
import { logDescriptionMeal } from "@/lib/meal/logDescriptionMeal";
import { mealTypeForTime } from "@/lib/meal/mealTypes";
import { useVoiceInput } from "@/lib/meal/useVoiceInput";
import { getPaywallGateReason } from "@/lib/pricing/entitlementStore";
import { haptic } from "@/lib/ui/haptics";
import { space } from "@/lib/ui/tokens";
import logError from "@/lib/utils/logError";
import { dayRollover } from "@/shared/domain";

type Props = {
  visible: boolean;
  onClose: () => void;
  onLogged: (mealId: string) => void;
};

/**
 * Sheet opened from the pencil icon on Scan Food: lets the user describe a meal
 * in a text area or by speaking via the mic, then logs it straight to the meal screen.
 */
export default function DescribeMealSheet({ visible, onClose, onLogged }: Props) {
  const router = useRouter();
  const [description, setDescription] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [keyboardHeight, setKeyboardHeight] = useState(0);

  const rollover = dayRollover(useProfile().data);
  const frequentFoods = useFrequentFoods(30);
  const frequentFoodNames = useMemo(
    () => frequentFoods.map((food) => food.item.name),
    [frequentFoods]
  );

  const voice = useVoiceInput(setDescription, { frequentFoodNames });

  useEffect(() => {
    const showEvent = Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
    const hideEvent = Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";
    const showSub = Keyboard.addListener(showEvent, (e) => {
      setKeyboardHeight(e.endCoordinates.height);
    });
    const hideSub = Keyboard.addListener(hideEvent, () => {
      setKeyboardHeight(0);
    });
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  const handleClose = () => {
    if (isSaving) return;
    voice.stop();
    setDescription("");
    onClose();
  };

  const handleSubmit = async () => {
    const trimmed = description.trim();
    if (!trimmed || isSaving) return;
    voice.stop();
    setIsSaving(true);

    try {
      const mealId = await logDescriptionMeal({
        mealType: mealTypeForTime(new Date(), rollover),
        description: trimmed,
      });
      haptic.success();
      if (isQueuedTextMeal(mealId)) {
        Toast.show({ text: "Saved. We'll count it when you're back online." });
      }
      setDescription("");
      onClose();
      onLogged(mealId);
    } catch (error) {
      logError("Describe meal sheet error", error);
      if (isAuthRequiredError(error)) {
        onClose();
        openAuthSheet({ reason: "Sign in to log meals with AI descriptions." });
        return;
      }
      if (getPaywallGateReason(error)) {
        Toast.show({
          text: error instanceof Error ? error.message : "Free AI limit reached.",
          variant: "error",
        });
        onClose();
        router.push({ pathname: "/app/(settings)/pro", params: { reason: "quota" } });
        return;
      }
      const unreachable = isOfflineError(error);
      Toast.show({
        text: unreachable
          ? "You're offline. Describing food needs a connection."
          : "Could not identify foods. Try being more specific.",
        variant: "error",
      });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <ModalSheet visible={visible} onClose={handleClose}>
      <View style={styles.header}>
        <Title variant="title1" serif highlight="food" highlightTone="diet">
          Describe food
        </Title>
        <Text variant="subhead" tone="textSecondary">
          Type a quick note or speak naturally — we estimate portions and macros.
        </Text>
      </View>
      <TextInput
        label="What did you eat?"
        placeholder="e.g. 2 roti, 1 katori dal, 1 apple"
        value={description}
        onChangeText={setDescription}
        multiline
        autoFocus
        editable={!isSaving}
        style={styles.textarea}
      />
      <View style={styles.actions}>
        <VoiceInputButton
          isListening={voice.isListening}
          onPress={() => void voice.toggle(description)}
          disabled={isSaving}
        />
      </View>
      <VoicePermissionBanner
        visible={voice.permissionDenied}
        message="Microphone access is needed to describe food by voice."
        actionLabel="Open settings"
        onOpenSettings={voice.openAppSettings}
      />
      <Button
        onPress={() => void handleSubmit()}
        disabled={!description.trim() || isSaving}
      >
        {isSaving ? "Adding..." : "Add food"}
      </Button>
      {keyboardHeight > 0 ? <View style={{ height: Math.max(0, keyboardHeight - space["2xl"]) }} /> : null}
    </ModalSheet>
  );
}

const styles = StyleSheet.create({
  header: {
    gap: space.xs,
  },
  textarea: {
    minHeight: space["4xl"] * 2,
    textAlignVertical: "top",
  },
  actions: {
    flexDirection: "row",
    alignItems: "center",
  },
});
