import { useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { type Href, useRouter } from "expo-router";

import Button from "@/components/ui/Button";
import OTPInput, { type OTPInputHandle } from "@/components/ui/OTPInput";
import Text from "@/components/ui/Text";
import TextInput, { type TextInputHandle } from "@/components/ui/TextInput";
import { Toast } from "@/components/ui/Toast";
import { ScreenFooter, ScreenFooterButton } from "@/components/ui/screen/ScreenFooter";
import { ScreenHeader, ScreenHeaderBackButton } from "@/components/ui/screen/ScreenHeader";
import { ScreenMain, ScreenMainScrollView, ScreenMainTitle } from "@/components/ui/screen/ScreenMain";
import { confirmSignInCode, requestSignInCode } from "@/lib/account/account";
import { ApiRequestError } from "@/lib/api/errors";
import useScrollY from "@/lib/hooks/reanimated/useScrollY";
import { useTranslation } from "@/lib/i18n";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Email sign-in with a one-time code. Used both to add an email to the guest
 * account (backup) and to restore an existing account on a new phone.
 */
export default function SignInScreen() {
  const router = useRouter();
  const { t } = useTranslation();
  const { scrollY, onScroll } = useScrollY();
  const [step, setStep] = useState<"email" | "code">("email");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const emailRef = useRef<TextInputHandle>(null);
  const codeRef = useRef<OTPInputHandle>(null);

  const failureText = (error: unknown) =>
    error instanceof ApiRequestError && error.code === "invalid_code"
      ? t("account.invalidCode")
      : error instanceof ApiRequestError && (error.code === "offline" || error.code === "timeout")
        ? t("account.offline")
        : error instanceof Error
          ? error.message
          : t("account.offline");

  const sendCode = async () => {
    if (!EMAIL_PATTERN.test(email.trim())) {
      emailRef.current?.flashError();
      Toast.show({ text: t("account.invalidEmail"), variant: "error" });
      return;
    }
    setBusy(true);
    try {
      await requestSignInCode(email);
      setStep("code");
    } catch (error) {
      Toast.show({ text: failureText(error), variant: "error" });
    } finally {
      setBusy(false);
    }
  };

  const verify = async (code: string) => {
    setBusy(true);
    try {
      const mode = await confirmSignInCode(email, code);
      Toast.show({ text: t(mode === "switched" ? "account.restored" : "account.linked"), variant: "success" });
      if (mode === "switched") {
        // The restored profile decides where the app lands (onboarding or home).
        if (router.canDismiss()) router.dismissAll();
        router.replace("/" as Href);
      } else if (router.canGoBack()) {
        router.back();
      } else {
        router.replace("/app" as Href);
      }
    } catch (error) {
      codeRef.current?.flashError();
      Toast.show({ text: failureText(error), variant: "error" });
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScreenMain edges={[]}>
      <ScreenHeader scrollY={scrollY}>
        <ScreenHeaderBackButton />
      </ScreenHeader>

      <ScreenMainScrollView scrollViewProps={{ onScroll }} safeAreaProps={{ edges: ["left", "right"] }}>
        {step === "email" ? (
          <>
            <ScreenMainTitle title={t("account.signIn")} description={t("account.replaceWarning")} />
            <TextInput
              ref={emailRef}
              label={t("account.emailLabel")}
              placeholder={t("account.emailPlaceholder")}
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              autoComplete="email"
              keyboardType="email-address"
              textContentType="emailAddress"
              autoFocus
              returnKeyType="send"
              onSubmitEditing={() => void sendCode()}
            />
          </>
        ) : (
          <>
            <ScreenMainTitle
              title={t("account.codeTitle")}
              description={t("account.codeDescription", { email: email.trim() })}
            />
            <View style={styles.code}>
              <OTPInput
                ref={codeRef}
                length={6}
                autoFocus
                editable={!busy}
                onFilled={(code) => void verify(code)}
              />
              <Button variant="text" size="sm" disabled={busy} onPress={() => void sendCode()}>
                {t("account.resend")}
              </Button>
            </View>
          </>
        )}
        {busy ? (
          <Text variant="caption" tone="textSecondary" style={styles.busy}>
            …
          </Text>
        ) : null}
      </ScreenMainScrollView>

      {step === "email" ? (
        <ScreenFooter>
          <ScreenFooterButton disabled={busy} onPress={() => void sendCode()}>
            {t("account.sendCode")}
          </ScreenFooterButton>
        </ScreenFooter>
      ) : null}
    </ScreenMain>
  );
}

const styles = StyleSheet.create({
  code: {
    gap: 16,
    alignItems: "center",
  },
  busy: {
    marginTop: 16,
    textAlign: "center",
  },
});
