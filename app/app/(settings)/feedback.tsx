import { useMemo, useRef, useState } from "react";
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
  ScreenMain,
  ScreenMainScrollView,
  ScreenMainTitle,
} from "@/components/ui/screen/ScreenMain";
import * as api from "@/lib/api/client";
import { track } from "@/lib/analytics";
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
  const { t } = useTranslation();
  const router = useRouter();
  const [category, setCategory] = useState<FeedbackCategory>("bug");
  const messageRef = useRef("");
  const [hasMessage, setHasMessage] = useState(false);
  const [isSending, setIsSending] = useState(false);

  const info = useMemo(() => buildInfo(), []);
  const labels = useMemo(() => FEEDBACK_CATEGORIES.map((c) => t(`feedback.${c}`)), [t]);
  const placeholder = {
    bug: t("feedback.placeholderBug"),
    idea: t("feedback.placeholderIdea"),
    other: t("feedback.placeholderOther"),
  }[category];
  const buildLabel = useMemo(
    () =>
      [
        info.appVersion,
        info.channel,
        info.updateId ? info.updateId.slice(0, 8) : "embedded",
      ]
        .filter(Boolean)
        .join(" · "),
    [info]
  );

  const send = async () => {
    const trimmed = messageRef.current.trim();
    if (!trimmed || isSending) return;
    setIsSending(true);
    try {
      await api.sendFeedback({ category, message: trimmed, ...info });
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
      <ScreenMainScrollView
        scrollViewProps={{ keyboardShouldPersistTaps: "handled" }}
        safeAreaProps={{ edges: ["left", "right", "bottom"] }}
      >
        <ScreenMainTitle description={t("feedback.description")} />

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
            defaultValue=""
            onChangeText={(txt) => {
              messageRef.current = txt;
              const nextHasMessage = txt.trim().length > 0;
              setHasMessage((prev) => (prev === nextHasMessage ? prev : nextHasMessage));
            }}
            multiline
            maxLength={4000}
            style={styles.multiline}
          />
          <Button onPress={() => void send()} disabled={!hasMessage || isSending}>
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
