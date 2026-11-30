import { useState } from "react";
import { Platform, StyleSheet, View } from "react-native";
import { useRouter } from "expo-router";
import * as Application from "expo-application";
import * as Updates from "expo-updates";

import Button from "@/components/ui/Button";
import SegmentedControl from "@/components/ui/SegmentedControl";
import Text from "@/components/ui/Text";
import TextInput from "@/components/ui/TextInput";
import { Toast } from "@/components/ui/Toast";
import {
  ScreenHeader,
  ScreenHeaderBackButton,
  ScreenHeaderTitle,
} from "@/components/ui/screen/ScreenHeader";
import {
  ScreenMain,
  ScreenMainScrollView,
  ScreenMainTitle,
} from "@/components/ui/screen/ScreenMain";
import * as api from "@/lib/api/client";
import { track } from "@/lib/analytics";
import useScrollY from "@/lib/hooks/reanimated/useScrollY";
import { useTranslation } from "@/lib/i18n";
import { haptic } from "@/lib/ui/haptics";
import { space } from "@/lib/ui/tokens";
import { FEEDBACK_CATEGORIES, type FeedbackCategory } from "@/shared/api";

/**
 * The build this copy of the app is running, so a report can be matched to
 * the OTA update it came from (see `npm run feedback` in server/).
 */
function buildInfo() {
  const appVersion = Application.nativeApplicationVersion ?? undefined;
  const build = Application.nativeBuildVersion;
  return {
    appVersion: appVersion && build ? `${appVersion} (${build})` : appVersion,
    updateId: Updates.isEmbeddedLaunch ? undefined : (Updates.updateId ?? undefined),
    channel: Updates.channel ?? (__DEV__ ? "dev" : undefined),
    platform: Platform.OS,
  };
}

/** Settings > Send feedback: free text to the server, tagged with the build. */
export default function FeedbackScreen() {
  const { scrollY, onScroll } = useScrollY();
  const { t } = useTranslation();
  const router = useRouter();
  const [category, setCategory] = useState<FeedbackCategory>("bug");
  const [message, setMessage] = useState("");
  const [isSending, setIsSending] = useState(false);

  const info = buildInfo();
  const labels = FEEDBACK_CATEGORIES.map((c) => t(`feedback.${c}`));
  const placeholder = {
    bug: t("feedback.placeholderBug"),
    idea: t("feedback.placeholderIdea"),
    other: t("feedback.placeholderOther"),
  }[category];
  const buildLabel = [
    info.appVersion,
    info.channel,
    info.updateId ? info.updateId.slice(0, 8) : "embedded",
  ]
    .filter(Boolean)
    .join(" · ");

  const send = async () => {
    if (!message.trim() || isSending) return;
    setIsSending(true);
    try {
      await api.sendFeedback({ category, message: message.trim(), ...info });
      track("feedback_sent", { category });
      haptic.success();
      Toast.show({ text: t("feedback.sent"), variant: "success" });
      router.back();
    } catch {
      Toast.show({ text: t("feedback.failed"), variant: "error" });
    } finally {
      setIsSending(false);
    }
  };

  return (
    <ScreenMain edges={[]}>
      <ScreenHeader scrollY={scrollY}>
        <ScreenHeaderBackButton />
        <ScreenHeaderTitle revealOnScroll title={t("feedback.title")} />
      </ScreenHeader>

      <ScreenMainScrollView
        scrollViewProps={{ onScroll, keyboardShouldPersistTaps: "handled" }}
        safeAreaProps={{ edges: ["left", "right"] }}
      >
        <ScreenMainTitle title={t("feedback.title")} description={t("feedback.description")} />

        <View style={styles.form}>
          <SegmentedControl
            options={labels}
            selectedOption={t(`feedback.${category}`)}
            onChange={(label) => {
              const index = labels.indexOf(label);
              if (index >= 0) setCategory(FEEDBACK_CATEGORIES[index]);
            }}
          />
          <TextInput
            label={t("feedback.message")}
            placeholder={placeholder}
            value={message}
            onChangeText={setMessage}
            multiline
            maxLength={4000}
            style={styles.multiline}
          />
          <Button onPress={() => void send()} disabled={!message.trim() || isSending}>
            {isSending ? t("feedback.sending") : t("feedback.send")}
          </Button>
          <Text variant="caption" tone="textSecondary">
            {t("feedback.buildInfo", { build: buildLabel })}
          </Text>
        </View>
      </ScreenMainScrollView>
    </ScreenMain>
  );
}

const styles = StyleSheet.create({
  form: {
    gap: space.lg,
  },
  multiline: {
    minHeight: 140,
    textAlignVertical: "top",
  },
});
