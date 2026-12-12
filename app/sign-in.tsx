import { useEffect, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { type Href, useRouter } from "expo-router";
import * as AppleAuthentication from "expo-apple-authentication";
import { MailIcon } from "lucide-react-native";
import Svg, { Path } from "react-native-svg";
import { KeyboardStickyView } from "react-native-keyboard-controller";

import Button from "@/components/ui/Button";
import OTPInput, { type OTPInputHandle } from "@/components/ui/OTPInput";
import Text from "@/components/ui/Text";
import TextInput, { type TextInputHandle } from "@/components/ui/TextInput";
import { Toast } from "@/components/ui/Toast";
import { ScreenFooter, ScreenFooterButton } from "@/components/ui/screen/ScreenFooter";
import { ScreenHeader, ScreenHeaderBackButton } from "@/components/ui/screen/ScreenHeader";
import { ScreenMain, ScreenMainScrollView, ScreenMainTitle } from "@/components/ui/screen/ScreenMain";
import { confirmSignInCode, requestSignInCode, signInWithProvider } from "@/lib/account/account";
import { isAppleSignInAvailable, isGoogleSignInAvailable } from "@/lib/account/providerSignIn";
import { ApiRequestError } from "@/lib/api/errors";
import useScrollY from "@/lib/hooks/reanimated/useScrollY";
import { useTranslation } from "@/lib/i18n";
import useColors from "@/lib/ui/useColors";
import type { AuthProvider, SignInResponse } from "@/shared/api";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const BUTTON_HEIGHT = 56;

/**
 * Sign in or sign up. Apple and Google come first; an emailed one-time code is
 * the fallback. Used both to back up the guest account (it is upgraded in
 * place) and to restore an existing account on a new phone.
 */
export default function SignInScreen() {
  const router = useRouter();
  const { t } = useTranslation();
  const { scheme, color } = useColors();
  const { scrollY, onScroll } = useScrollY();
  const googleAvailable = isGoogleSignInAvailable();
  const [appleAvailable, setAppleAvailable] = useState(false);
  const [step, setStep] = useState<"choose" | "email" | "code">(googleAvailable ? "choose" : "email");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const emailRef = useRef<TextInputHandle>(null);
  const codeRef = useRef<OTPInputHandle>(null);

  useEffect(() => {
    let active = true;
    void isAppleSignInAvailable().then((available) => {
      if (!active) return;
      setAppleAvailable(available);
      // Without Google the screen opened on the email step; offer Apple first.
      if (available) setStep((current) => (current === "email" ? "choose" : current));
    });
    return () => {
      active = false;
    };
  }, []);

  const hasProviders = appleAvailable || googleAvailable;

  const failureText = (error: unknown) =>
    error instanceof ApiRequestError && error.code === "invalid_code"
      ? t("account.invalidCode")
      : error instanceof ApiRequestError && error.code === "invalid_token"
        ? t("account.providerFailed")
        : error instanceof ApiRequestError && (error.code === "offline" || error.code === "timeout")
          ? t("account.offline")
          : error instanceof ApiRequestError
            ? error.message
            : t("account.providerFailed");

  const done = (mode: SignInResponse["mode"]) => {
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
  };

  const continueWith = async (provider: AuthProvider) => {
    if (busy) return;
    setBusy(true);
    try {
      const mode = await signInWithProvider(provider);
      if (mode) done(mode);
    } catch (error) {
      Toast.show({ text: failureText(error), variant: "error" });
    } finally {
      setBusy(false);
    }
  };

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
      done(await confirmSignInCode(email, code));
    } catch (error) {
      codeRef.current?.flashError();
      Toast.show({ text: failureText(error), variant: "error" });
    } finally {
      setBusy(false);
    }
  };

  // Back steps through the flow before leaving the screen.
  const back =
    step === "code"
      ? () => {
          setStep("email");
        }
      : step === "email" && hasProviders
        ? () => {
            setStep("choose");
          }
        : undefined;

  return (
    <ScreenMain edges={[]}>
      <ScreenHeader scrollY={scrollY}>
        <ScreenHeaderBackButton onPress={back} />
      </ScreenHeader>

      <ScreenMainScrollView scrollViewProps={{ onScroll }} safeAreaProps={{ edges: ["left", "right"] }}>
        {step === "choose" ? (
          <>
            <ScreenMainTitle title={t("account.chooseTitle")} description={t("account.chooseDescription")} />
            <View style={styles.options}>
              {appleAvailable ? (
                <AppleAuthentication.AppleAuthenticationButton
                  buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
                  buttonStyle={
                    scheme === "dark"
                      ? AppleAuthentication.AppleAuthenticationButtonStyle.WHITE
                      : AppleAuthentication.AppleAuthenticationButtonStyle.BLACK
                  }
                  cornerRadius={BUTTON_HEIGHT / 2}
                  style={[styles.appleButton, busy && styles.disabled]}
                  onPress={() => void continueWith("apple")}
                />
              ) : null}
              {googleAvailable ? (
                <Button
                  variant="outline"
                  disabled={busy}
                  accessibilityLabel={t("account.continueWithGoogle")}
                  onPress={() => void continueWith("google")}
                >
                  <View style={styles.buttonContent}>
                    <GoogleLogo />
                    <Text variant="body" weight="600" tone="text">
                      {t("account.continueWithGoogle")}
                    </Text>
                  </View>
                </Button>
              ) : null}

              <View style={styles.divider}>
                <View style={[styles.rule, { backgroundColor: color("border") }]} />
                <Text variant="caption" tone="textTertiary">
                  {t("account.or")}
                </Text>
                <View style={[styles.rule, { backgroundColor: color("border") }]} />
              </View>

              <Button
                variant="secondary"
                disabled={busy}
                onPress={() => {
                  setStep("email");
                }}
              >
                <View style={styles.buttonContent}>
                  <MailIcon size={20} color={color("text")} />
                  <Text variant="body" weight="600" tone="text">
                    {t("account.continueWithEmail")}
                  </Text>
                </View>
              </Button>
            </View>
            <Text variant="caption" tone="textSecondary" style={styles.note}>
              {t("account.replaceWarningAny")}
            </Text>
          </>
        ) : step === "email" ? (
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
              // No autoFocus: the keyboard would open over "Send code" before
              // the user has read the screen.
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
        // Rides above the keyboard, so "Send code" stays reachable while typing.
        <KeyboardStickyView>
          <ScreenFooter>
            <ScreenFooterButton disabled={busy} onPress={() => void sendCode()}>
              {t("account.sendCode")}
            </ScreenFooterButton>
          </ScreenFooter>
        </KeyboardStickyView>
      ) : null}
    </ScreenMain>
  );
}

/* eslint-disable no-restricted-syntax -- Google's brand colors are fixed by its sign-in guidelines. */
const GOOGLE_RED = "#EA4335";
const GOOGLE_BLUE = "#4285F4";
const GOOGLE_YELLOW = "#FBBC05";
const GOOGLE_GREEN = "#34A853";
/* eslint-enable no-restricted-syntax */

/** Google's multicolor "G", per their sign-in branding guidelines. */
function GoogleLogo() {
  return (
    <Svg width={20} height={20} viewBox="0 0 48 48">
      <Path
        fill={GOOGLE_RED}
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <Path
        fill={GOOGLE_BLUE}
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <Path
        fill={GOOGLE_YELLOW}
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <Path
        fill={GOOGLE_GREEN}
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
    </Svg>
  );
}

const styles = StyleSheet.create({
  options: {
    gap: 12,
  },
  appleButton: {
    height: BUTTON_HEIGHT,
    width: "100%",
  },
  disabled: {
    opacity: 0.5,
  },
  buttonContent: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
  },
  divider: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginVertical: 4,
  },
  rule: {
    flex: 1,
    height: StyleSheet.hairlineWidth,
  },
  note: {
    marginTop: 20,
    textAlign: "center",
  },
  code: {
    gap: 16,
    alignItems: "center",
  },
  busy: {
    marginTop: 16,
    textAlign: "center",
  },
});
