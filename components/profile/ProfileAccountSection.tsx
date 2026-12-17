import { useEffect, useState } from "react";
import SignInSheet from "@/components/auth/SignInSheet";
import AlertDialog from "@/components/ui/AlertDialog";
import ListRow from "@/components/ui/ListRow";
import ListSection from "@/components/ui/ListSection";
import { Toast } from "@/components/ui/Toast";
import * as api from "@/lib/api/client";
import { deleteAccount, signOut, useAuthSession } from "@/lib/auth/authClient";
import { pullCloudSync, pushCloudSync } from "@/lib/sync/cloudSync";
import type { MeResponse } from "@/shared/api";

type Props = {
  region?: string;
};

/**
 * Account sign-in (Apple, Google, Email OTP), tier/quota readout, cloud backup, and account deletion.
 */
export default function ProfileAccountSection({ region = "IN" }: Props) {
  const session = useAuthSession();
  const [me, setMe] = useState<MeResponse | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [deleting, setDeleting] = useState(false);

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

  const handleDeleteAccount = async () => {
    if (deleting) return;
    setDeleting(true);
    try {
      await deleteAccount();
      setMe(null);
      Toast.show({ text: "Account permanently deleted.", variant: "default" });
    } catch {
      Toast.show({ text: "Could not delete account right now.", variant: "error" });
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
            <ListRow
              title={syncing ? "Syncing…" : "Back up to cloud"}
              onPress={syncing || deleting ? undefined : () => void handleBackup()}
            />
            <ListRow
              title="Restore from cloud"
              onPress={syncing || deleting ? undefined : () => void handleRestore()}
            />
            <ListRow
              title="Sign out"
              onPress={syncing || deleting ? undefined : () => void handleSignOut()}
            />
            <ListRow
              title={deleting ? "Deleting account…" : "Delete account"}
              destructive
              chevron={false}
              onPress={
                syncing || deleting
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
          setMe(res.me);
        }}
      />

      <AlertDialog
        open={deleteDialogOpen}
        onOpenChange={setDeleteDialogOpen}
        destructive
        title="Delete account?"
        description="This permanently deletes your Ripe account, cloud backup, and uploaded photos. Your on-device logs stay until you reset data."
        confirmText="Delete account"
        onConfirm={() => {
          void handleDeleteAccount();
        }}
      />
    </>
  );
}
