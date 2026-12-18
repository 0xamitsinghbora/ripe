import * as AppleAuthentication from "expo-apple-authentication";
import { useEffect, useState } from "react";
import { Platform, ScrollView, StyleSheet, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import Button from "@/components/ui/Button";
import ErrorBanner from "@/components/ui/ErrorBanner";
import ModalSheet from "@/components/ui/ModalSheet";
import Text from "@/components/ui/Text";
import TextInput from "@/components/ui/TextInput";
import Title from "@/components/ui/Title";
import { Toast } from "@/components/ui/Toast";
import { useTheme } from "@/context/ThemeContext";
import { trackEvent } from "@/lib/analytics";
import { ApiRequestError } from "@/lib/api/errors";
import {
  fetchAuthProviders,
  sendEmailOtp,
  signInWithApple,
  signInWithGoogle,
  verifyEmailOtp,
  type SignInResult,
} from "@/lib/auth/authClient";
import { normalizeOtpInput } from "@/lib/auth/authHelpers";
import { minTouch, radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import type { AuthProvidersResponse } from "@/shared/api";

type Props = {
  visible: boolean;
  onClose: () => void;
  region?: string;
  subtitle?: string;
  onSignedIn?: (result: SignInResult) => void;
};

function GoogleMark({ fill }: { fill: string }) {
  return (
    <Svg width={18} height={18} viewBox="0 0 24 24">
      <Path
        fill={fill}
        d="M23.745 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-8.97ZM12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24ZM5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14ZM12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
      />
    </Svg>
  );
}

export default function SignInSheet({
  visible,
  onClose,
  region,
  subtitle,
  onSignedIn,
}: Props) {
  const { scheme } = useTheme();
  const { color } = useColors();
  const [providers, setProviders] = useState<AuthProvidersResponse>({
    emailOtp: true,
    apple: false,
    google: false,
  });
  const [appleNativeAvailable, setAppleNativeAvailable] = useState(false);
  const [step, setStep] = useState<"email" | "otp">("email");
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resendCooldown, setResendCooldown] = useState(0);

  useEffect(() => {
    if (!visible) {
      setStep("email");
      setOtp("");
      setBusy(false);
      setError(null);
      setResendCooldown(0);
      return;
    }
    setError(null);
    let active = true;
    void fetchAuthProviders().then((p) => {
      if (active) setProviders(p);
    });
    if (Platform.OS === "ios") {
      void AppleAuthentication.isAvailableAsync()
        .then((available) => {
          if (active) setAppleNativeAvailable(available);
        })
        .catch(() => undefined);
    }
    return () => {
      active = false;
    };
  }, [visible]);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setInterval(() => {
      setResendCooldown((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => {
      clearInterval(timer);
    };
  }, [resendCooldown]);

  const finishSignIn = (res: SignInResult) => {
    setOtp("");
    setStep("email");
    Toast.show({
      text:
        res.syncResult === "restored"
          ? "Signed in and restored your cloud backup."
          : res.syncResult === "backed_up"
            ? "Signed in and backed up your data."
            : "Signed in.",
      variant: "success",
    });
    onSignedIn?.(res);
    onClose();
  };

  const handleApple = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    trackEvent("auth_started", { provider: "apple" });
    try {
      const res = await signInWithApple(region);
      if (res) {
        trackEvent("auth_succeeded", {
          provider: "apple",
          sync_result: res.syncResult,
          region: res.session.user.region,
        });
        finishSignIn(res);
      }
    } catch (err) {
      trackEvent("auth_failed", {
        provider: "apple",
        error_code: err instanceof ApiRequestError ? err.code : "unknown",
      });
      setError(err instanceof Error ? err.message : "Could not sign in with Apple.");
    } finally {
      setBusy(false);
    }
  };

  const handleGoogle = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    trackEvent("auth_started", { provider: "google" });
    try {
      const res = await signInWithGoogle(region);
      if (res) {
        trackEvent("auth_succeeded", {
          provider: "google",
          sync_result: res.syncResult,
          region: res.session.user.region,
        });
        finishSignIn(res);
      }
    } catch (err) {
      trackEvent("auth_failed", {
        provider: "google",
        error_code: err instanceof ApiRequestError ? err.code : "unknown",
      });
      setError(err instanceof Error ? err.message : "Could not sign in with Google.");
    } finally {
      setBusy(false);
    }
  };

  const handleSendOtp = async () => {
    if (!email.trim().includes("@")) {
      setError("Enter a valid email address.");
      return;
    }
    setBusy(true);
    setError(null);
    trackEvent("auth_started", { provider: "email_otp" });
    try {
      await sendEmailOtp(email);
      setStep("otp");
      setResendCooldown(30);
      Toast.show({ text: "Verification code sent to your email.", variant: "success" });
    } catch (err) {
      trackEvent("auth_failed", {
        provider: "email_otp",
        error_code: err instanceof ApiRequestError ? err.code : "otp_send_failed",
      });
      setError(err instanceof Error ? err.message : "Could not send code.");
    } finally {
      setBusy(false);
    }
  };

  const handleResendOtp = async () => {
    if (busy || resendCooldown > 0) return;
    setBusy(true);
    setError(null);
    try {
      await sendEmailOtp(email);
      setResendCooldown(30);
      Toast.show({ text: "New verification code sent.", variant: "success" });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not resend code.");
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyOtp = async () => {
    if (otp.trim().length < 6) {
      setError("Enter the 6-digit verification code.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await verifyEmailOtp(email, otp, region);
      trackEvent("auth_succeeded", {
        provider: "email_otp",
        sync_result: res.syncResult,
        region: res.session.user.region,
      });
      finishSignIn(res);
    } catch (err) {
      trackEvent("auth_failed", {
        provider: "email_otp",
        error_code: err instanceof ApiRequestError ? err.code : "otp_verify_failed",
      });
      setError(err instanceof Error ? err.message : "Invalid or expired code.");
    } finally {
      setBusy(false);
    }
  };

  const showAppleNative = Platform.OS === "ios" && appleNativeAvailable;
  const showAppleOAuth = !showAppleNative && providers.apple;
  const showGoogle = providers.google;
  const hasSocialProviders = showAppleNative || showAppleOAuth || showGoogle;

  return (
    <ModalSheet visible={visible} onClose={onClose}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.sheetContent}
      >
        <View style={styles.header}>
          <Text variant="overline" tone="diet">
            Account & sync
          </Text>
          <Title
            variant="title1"
            serif
            highlight={step === "email" ? "Ripe" : "code"}
            highlightTone="diet"
          >
            {step === "email" ? "Sign in to Ripe" : "Enter verification code"}
          </Title>
          <Text variant="subhead" tone="textSecondary">
            {step === "email"
              ? subtitle ?? "Back up your meals, workouts, and Ripe Pro across devices."
              : `Enter the 6-digit code sent to ${email.trim().toLowerCase()}.`}
          </Text>
        </View>

        {step === "email" ? (
          <>
            {hasSocialProviders ? (
              <>
                <View style={styles.socialStack}>
                  {showAppleNative ? (
                    <View pointerEvents={busy ? "none" : "auto"} style={busy ? styles.disabled : undefined}>
                      <AppleAuthentication.AppleAuthenticationButton
                        buttonType={AppleAuthentication.AppleAuthenticationButtonType.SIGN_IN}
                        buttonStyle={
                          scheme === "dark"
                            ? AppleAuthentication.AppleAuthenticationButtonStyle.WHITE
                            : AppleAuthentication.AppleAuthenticationButtonStyle.BLACK
                        }
                        cornerRadius={radius.md}
                        style={styles.appleButton}
                        onPress={() => {
                          void handleApple();
                        }}
                      />
                    </View>
                  ) : showAppleOAuth ? (
                    <Button variant="outline" disabled={busy} onPress={() => void handleApple()}>
                      Continue with Apple
                    </Button>
                  ) : null}

                  {showGoogle ? (
                    <Button
                      variant="outline"
                      disabled={busy}
                      icon={<GoogleMark fill={color("text")} />}
                      onPress={() => {
                        void handleGoogle();
                      }}
                    >
                      Continue with Google
                    </Button>
                  ) : null}
                </View>

                <View style={styles.dividerRow}>
                  <View style={[styles.dividerLine, { backgroundColor: color("border") }]} />
                  <Text variant="caption" tone="textTertiary">
                    or continue with email
                  </Text>
                  <View style={[styles.dividerLine, { backgroundColor: color("border") }]} />
                </View>
              </>
            ) : null}

            <TextInput
              label="Email"
              value={email}
              onChangeText={setEmail}
              placeholder="you@example.com"
              autoCapitalize="none"
              keyboardType="email-address"
              autoComplete="email"
              editable={!busy}
            />
          </>
        ) : (
          <TextInput
            label="6-digit code"
            value={otp}
            onChangeText={(text) => {
              setOtp(normalizeOtpInput(text));
            }}
            placeholder="123456"
            keyboardType="number-pad"
            autoComplete="one-time-code"
            textContentType="oneTimeCode"
            maxLength={6}
            editable={!busy}
          />
        )}

        {error ? (
          <ErrorBanner
            message={error}
            onDismiss={() => {
              setError(null);
            }}
          />
        ) : null}

        <View style={styles.actions}>
          {step === "email" ? (
            <Button disabled={busy} onPress={() => void handleSendOtp()}>
              {busy ? "Sending…" : "Send sign-in code"}
            </Button>
          ) : (
            <>
              <Button disabled={busy} onPress={() => void handleVerifyOtp()}>
                {busy ? "Verifying…" : "Verify & sign in"}
              </Button>
              <Button
                variant="outline"
                disabled={busy || resendCooldown > 0}
                onPress={() => void handleResendOtp()}
              >
                {resendCooldown > 0 ? `Resend code in ${resendCooldown}s` : "Resend code"}
              </Button>
              <Button
                variant="ghost"
                disabled={busy}
                onPress={() => {
                  setStep("email");
                  setOtp("");
                  setResendCooldown(0);
                  setError(null);
                }}
              >
                Use another email
              </Button>
            </>
          )}
        </View>
      </ScrollView>
    </ModalSheet>
  );
}

const styles = StyleSheet.create({
  sheetContent: {
    gap: space.md,
    paddingBottom: space.sm,
  },
  header: {
    gap: space.xs,
  },
  socialStack: {
    gap: space.sm,
  },
  appleButton: {
    width: "100%",
    height: minTouch + space.xs,
  },
  disabled: {
    opacity: 0.4,
  },
  dividerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
  },
  dividerLine: {
    flex: 1,
    height: StyleSheet.hairlineWidth,
  },
  actions: {
    gap: space.sm,
  },
});
