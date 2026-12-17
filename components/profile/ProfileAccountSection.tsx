import Button from "@/components/ui/Button";
import ErrorBanner from "@/components/ui/ErrorBanner";
import ListRow from "@/components/ui/ListRow";
import ListSection from "@/components/ui/ListSection";
import ModalSheet from "@/components/ui/ModalSheet";
import Text from "@/components/ui/Text";
import TextInput from "@/components/ui/TextInput";
import { Toast } from "@/components/ui/Toast";
import * as api from "@/lib/api/client";
import { sendEmailOtp, signOut, useAuthSession, verifyEmailOtp } from "@/lib/auth/authClient";
import { pullCloudSync, pushCloudSync } from "@/lib/sync/cloudSync";
import { space } from "@/lib/ui/tokens";
import type { MeResponse } from "@/shared/api";
import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";

type Props = {
  region?: string;
};

/**
 * Account sign-in (Better Auth Email OTP), tier/quota readout, and cloud backup/restore.
 */
export default function ProfileAccountSection({ region = "IN" }: Props) {
  const session = useAuthSession();
  const [me, setMe] = useState<MeResponse | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [step, setStep] = useState<"email" | "otp">("email");
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [busy, setBusy] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!session) {
      setMe(null);
      return;
    }
    let active = true;
    api
      .getMe()
      .then((res) => {
        if (active) setMe(res);
      })
      .catch(() => {
        // Keep cached session display if offline.
      });
    return () => {
      active = false;
    };
  }, [session]);

  const handleSendOtp = async () => {
    if (!email.trim().includes("@")) {
      setError("Enter a valid email address.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await sendEmailOtp(email);
      setStep("otp");
      Toast.show({ text: "Verification code sent (check server console locally).", variant: "success" });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send code.");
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
      setMe(res.me);
      setSheetOpen(false);
      setOtp("");
      setStep("email");
      Toast.show({
        text:
          res.syncResult === "restored"
            ? "Signed in and restored your cloud backup."
            : "Signed in and backed up your data.",
        variant: "success",
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Invalid or expired code.");
    } finally {
      setBusy(false);
    }
  };

  const handleBackup = async () => {
    setSyncing(true);
    try {
      await pushCloudSync();
      Toast.show({ text: "Cloud backup saved.", variant: "success" });
    } catch {
      Toast.show({ text: "Could not reach server to back up.", variant: "error" });
    } finally {
      setSyncing(false);
    }
  };

  const handleRestore = async () => {
    setSyncing(true);
    try {
      const restored = await pullCloudSync();
      Toast.show({
        text: restored ? "Cloud backup restored." : "No cloud backup saved yet.",
        variant: restored ? "success" : "default",
      });
    } catch {
      Toast.show({ text: "Could not reach server to restore.", variant: "error" });
    } finally {
      setSyncing(false);
    }
  };

  const handleSignOut = async () => {
    await signOut();
    setMe(null);
    Toast.show({ text: "Signed out.", variant: "default" });
  };

  const quotaLabel = me
    ? `${me.entitlement.isPaid ? "Pro" : "Free"} · ${me.quota.remaining}/${me.quota.limit} ${
        me.quota.window === "lifetime" ? "total" : "today"
      }`
    : session
      ? "Signed in"
      : "Not signed in";

  return (
    <>
      <ListSection title="Account & Backup">
        {session ? (
          <>
            <ListRow title={session.user.email} value={quotaLabel} chevron={false} />
            <ListRow
              title={syncing ? "Syncing…" : "Back up to cloud"}
              onPress={syncing ? undefined : () => void handleBackup()}
            />
            <ListRow
              title="Restore from cloud"
              onPress={syncing ? undefined : () => void handleRestore()}
            />
            <ListRow title="Sign out" onPress={() => void handleSignOut()} />
          </>
        ) : (
          <ListRow
            title="Sign in & cloud backup"
            value="Off"
            onPress={() => {
              setError(null);
              setStep("email");
              setSheetOpen(true);
            }}
          />
        )}
      </ListSection>

      <ModalSheet
        visible={sheetOpen}
        onClose={() => {
          setSheetOpen(false);
        }}
        style={styles.sheet}
      >
        <Text variant="title2">
          {step === "email" ? "Sign in to Ripe" : "Enter verification code"}
        </Text>
        <Text variant="subhead" tone="textSecondary">
          {step === "email"
            ? "Back up your meals, workouts, and plan across devices."
            : `Enter the 6-digit code sent to ${email.trim().toLowerCase()}.`}
        </Text>

        {step === "email" ? (
          <TextInput
            label="Email"
            value={email}
            onChangeText={setEmail}
            placeholder="you@example.com"
            autoCapitalize="none"
            keyboardType="email-address"
            autoComplete="email"
          />
        ) : (
          <TextInput
            label="6-digit code"
            value={otp}
            onChangeText={setOtp}
            placeholder="123456"
            keyboardType="number-pad"
            maxLength={6}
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
                variant="ghost"
                disabled={busy}
                onPress={() => {
                  setStep("email");
                  setError(null);
                }}
              >
                Use another email
              </Button>
            </>
          )}
        </View>
      </ModalSheet>
    </>
  );
}

const styles = StyleSheet.create({
  sheet: {
    gap: space.md,
  },
  actions: {
    gap: space.sm,
  },
});
