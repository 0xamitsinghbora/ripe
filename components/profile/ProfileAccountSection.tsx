import { useEffect, useState } from "react";
import { Platform } from "react-native";
import SignInSheet from "@/components/auth/SignInSheet";
import AlertDialog from "@/components/ui/AlertDialog";
import ListRow from "@/components/ui/ListRow";
import ListSection from "@/components/ui/ListSection";
import { Toast } from "@/components/ui/Toast";
import * as api from "@/lib/api/client";
import {
  deleteAccount,
  fetchAuthProviders,
  linkAppleAccount,
  linkGoogleAccount,
  revokeOtherSessions,
  signOut,
  useAuthSession,
} from "@/lib/auth/authClient";
import { pullCloudSync, pushCloudSync } from "@/lib/sync/cloudSync";
import type { AuthProvidersResponse, MeResponse } from "@/shared/api";

type Props = {
  region?: string;
};

function formatProviderLabel(id: string): string {
  if (id === "apple") return "Apple";
  if (id === "google") return "Google";
  if (id === "email" || id === "email-otp") return "Email";
  return id;
}

/**
 * Account sign-in (Apple, Google, Email OTP), linked methods, tier/quota readout,
 * cloud backup, and account deletion.
 */
export default function ProfileAccountSection({ region }: Props) {
  const session = useAuthSession();
  const [me, setMe] = useState<MeResponse | null>(null);
  const [providers, setProviders] = useState<AuthProvidersResponse | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [restoreDialogOpen, setRestoreDialogOpen] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [linking, setLinking] = useState<"apple" | "google" | null>(null);
  const [revokingOthers, setRevokingOthers] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!session) {
      setMe(null);
      return;
    }
    let active = true;
    void Promise.all([
      api.getMe().then((res) => {
        if (active) setMe(res);
      }),
      fetchAuthProviders().then((p) => {
        if (active) setProviders(p);
      }),
    ]).catch(() => {
      // Keep cached session display if offline.
    });
    return () => {
      active = false;
    };
  }, [session]);

  const handleBackup = async () => {
    setSyncing(true);
    try {
      await pushCloudSync();
      Toast.show({ text: "Cloud backup saved.", variant: "success" });
    } catch {
      Toast.show({ text: "Could not reach the server to back up. Check your connection and try again.", variant: "error" });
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
      Toast.show({ text: "Could not reach the server to restore. Check your connection and try again.", variant: "error" });
    } finally {
      setSyncing(false);
    }
  };

  const handleLink = async (provider: "apple" | "google") => {
    if (linking || syncing || deleting) return;
    setLinking(provider);
    try {
      const updated = provider === "apple" ? await linkAppleAccount() : await linkGoogleAccount();
      if (updated) {
        setMe(updated);
        Toast.show({
          text: `${formatProviderLabel(provider)} linked to your account.`,
          variant: "success",
        });
      }
    } catch (err) {
      Toast.show({
        text: err instanceof Error ? err.message : `Could not link ${formatProviderLabel(provider)}.`,
        variant: "error",
      });
    } finally {
      setLinking(null);
    }
  };

  const handleSignOut = async () => {
    await signOut();
    setMe(null);
    Toast.show({ text: "Signed out.", variant: "default" });
  };

  const handleRevokeOtherSessions = async () => {
    if (revokingOthers || busy) return;
    setRevokingOthers(true);
    try {
      const count = await revokeOtherSessions();
      Toast.show({
        text:
          count === 0
            ? "No other active sessions found."
            : `Signed out of ${count} other ${count === 1 ? "device" : "devices"}.`,
        variant: "success",
      });
    } catch {
      Toast.show({ text: "Could not sign out other devices. Check your connection and try again.", variant: "error" });
    } finally {
      setRevokingOthers(false);
    }
  };

  const handleDeleteAccount = async () => {
    if (deleting) return;
    setDeleting(true);
    try {
      await deleteAccount();
      setMe(null);
      Toast.show({ text: "Account permanently deleted.", variant: "default" });
    } catch {
      Toast.show({ text: "Could not delete your account. Check your connection and try again.", variant: "error" });
    } finally {
      setDeleting(false);
    }
  };

  const quotaLabel = me
    ? `${me.entitlement.isPaid ? "Pro" : "Free"} · ${me.quota.remaining}/${me.quota.limit} ${
        me.quota.window === "lifetime" ? "total" : "today"
      }`
    : session
      ? "Signed in"
      : "Not signed in";

  const linkedSet = new Set(me?.linkedProviders ?? []);
  const linkedSummary = me?.linkedProviders?.length
    ? me.linkedProviders.map(formatProviderLabel).join(" · ")
    : "Email";
  const canLinkApple =
    Boolean(me) && !linkedSet.has("apple") && (Platform.OS === "ios" || Boolean(providers?.apple));
  const canLinkGoogle = Boolean(me) && !linkedSet.has("google") && Boolean(providers?.google);
  const busy = syncing || deleting || revokingOthers || linking !== null;

  const deleteWarning =
    me?.entitlement.isPaid && me.entitlement.source === "revenuecat"
      ? "This permanently deletes your Ripe account, cloud backup, and uploaded photos. Active App Store or Google Play subscriptions must still be cancelled in your store settings."
      : me?.entitlement.isPaid && me.entitlement.source === "stripe"
        ? "This permanently deletes your Ripe account, cloud backup, and uploaded photos, and cancels your active Stripe subscription."
        : "This permanently deletes your Ripe account, cloud backup, and uploaded photos. Your on-device logs stay until you reset data.";

  return (
    <>
      <ListSection title="Account & Backup">
        {session ? (
          <>
            <ListRow
              title={session.user.name || session.user.email}
              subtitle={session.user.name ? session.user.email : undefined}
              value={quotaLabel}
              chevron={false}
            />
            {me ? (
              <ListRow title="Sign-in methods" value={linkedSummary} chevron={false} />
            ) : null}
            {canLinkApple ? (
              <ListRow
                title={linking === "apple" ? "Linking Apple…" : "Link Apple ID"}
                onPress={busy ? undefined : () => void handleLink("apple")}
              />
            ) : null}
            {canLinkGoogle ? (
              <ListRow
                title={linking === "google" ? "Linking Google…" : "Link Google account"}
                onPress={busy ? undefined : () => void handleLink("google")}
              />
            ) : null}
            <ListRow
              title={syncing ? "Syncing…" : "Back up to cloud"}
              onPress={busy ? undefined : () => void handleBackup()}
            />
            <ListRow
              title="Restore from cloud"
              onPress={
                busy
                  ? undefined
                  : () => {
                      setRestoreDialogOpen(true);
                    }
              }
            />
            <ListRow
              title={revokingOthers ? "Signing out other devices…" : "Sign out other devices"}
              onPress={busy ? undefined : () => void handleRevokeOtherSessions()}
            />
            <ListRow
              title="Sign out"
              onPress={busy ? undefined : () => void handleSignOut()}
            />
            <ListRow
              title={deleting ? "Deleting account…" : "Delete account"}
              destructive
              chevron={false}
              onPress={
                busy
                  ? undefined
                  : () => {
                      setDeleteDialogOpen(true);
                    }
              }
            />
          </>
        ) : (
          <ListRow
            title="Sign in & cloud backup"
            value="Off"
            onPress={() => {
              setSheetOpen(true);
            }}
          />
        )}
      </ListSection>

      <SignInSheet
        visible={sheetOpen}
        region={region}
        onClose={() => {
          setSheetOpen(false);
        }}
        onSignedIn={(res) => {
          if (res.me) setMe(res.me);
        }}
      />

      <AlertDialog
        open={restoreDialogOpen}
        onOpenChange={setRestoreDialogOpen}
        destructive
        title="Restore from cloud?"
        description="This replaces the meals, workouts and profile on this phone with your last cloud backup. Anything logged since that backup will be lost."
        confirmText="Restore"
        onConfirm={() => {
          void handleRestore();
        }}
      />

      <AlertDialog
        open={deleteDialogOpen}
        onOpenChange={setDeleteDialogOpen}
        destructive
        title="Delete account?"
        description={deleteWarning}
        confirmText="Delete account"
        onConfirm={() => {
          void handleDeleteAccount();
        }}
      />
    </>
  );
}
