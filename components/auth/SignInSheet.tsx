import * as AppleAuthentication from "expo-apple-authentication";
import { useEffect, useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import Button from "@/components/ui/Button";
import ErrorBanner from "@/components/ui/ErrorBanner";
import ModalSheet from "@/components/ui/ModalSheet";
import Text from "@/components/ui/Text";
import TextInput from "@/components/ui/TextInput";
import Title from "@/components/ui/Title";
import GoogleMark from "./GoogleMark";
import { Toast } from "@/components/ui/Toast";
import { useTheme } from "@/context/ThemeContext";
import { trackEvent } from "@/lib/analytics";
import { ApiRequestError } from "@/lib/api/errors";
import {
  sendEmailOtp,
  verifyEmailOtp,
  type SignInResult,
} from "@/lib/auth/authClient";
import { normalizeOtpInput } from "@/lib/auth/authHelpers";
import useSocialSignIn from "@/lib/auth/useSocialSignIn";
import { minTouch, radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";

type Props = {
  visible: boolean;
  onClose: () => void;
  region?: string;
  subtitle?: string;
  onSignedIn?: (result: SignInResult) => void;
};

export default function SignInSheet({
  visible,
  onClose,
  region,
  subtitle,
  onSignedIn,
}: Props) {
  const { scheme } = useTheme();
  const { color } = useColors();
  const [step, setStep] = useState<"email" | "otp">("email");
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [emailBusy, setBusy] = useState(false);
  const [emailError, setError] = useState<string | null>(null);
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

  const social = useSocialSignIn({ active: visible, region, onSignedIn: finishSignIn });
  const busy = emailBusy || social.busy;
  const error = emailError ?? social.error;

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

  const hasSocialProviders = social.apple !== undefined || social.google;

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
                  {social.apple === "native" ? (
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
                          void social.signIn("apple");
                        }}
                      />
                    </View>
                  ) : social.apple === "web" ? (
                    <Button variant="outline" disabled={busy} onPress={() => void social.signIn("apple")}>
                      Continue with Apple
                    </Button>
                  ) : null}

                  {social.google ? (
                    <Button
                      variant="outline"
                      disabled={busy}
                      icon={<GoogleMark fill={color("text")} />}
                      onPress={() => {
                        void social.signIn("google");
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
              social.clearError();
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
