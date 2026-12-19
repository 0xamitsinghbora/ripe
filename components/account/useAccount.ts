import { useEffect, useState } from "react";
import { Platform } from "react-native";
import { Toast } from "@/components/ui/Toast";
import * as api from "@/lib/api/client";
import {
  fetchAuthProviders,
  linkAppleAccount,
  linkGoogleAccount,
  revokeOtherSessions,
  signOut,
  useAuthSession,
} from "@/lib/auth/authClient";
import { pullCloudSync, pushCloudSync } from "@/lib/sync/cloudSync";
import type { AuthProvidersResponse, MeResponse } from "@/shared/api";

const NAMES = { apple: "Apple", google: "Google" } as const;
type Linkable = keyof typeof NAMES;

/** What the account screen is doing right now, so one thing runs at a time. */
type Job = "backup" | "restore" | "others" | Linkable;

async function restoreBackup(): Promise<string> {
  return (await pullCloudSync()) ? "Backup restored" : "There's no backup yet";
}

async function backUp(): Promise<string> {
  await pushCloudSync();
  return "Backed up";
}

async function signOutOthers(): Promise<string> {
  const count = await revokeOtherSessions();
  if (count === 0) return "No other devices were signed in";
  return count === 1 ? "Signed out 1 other device" : `Signed out ${count} other devices`;
}

/** The signed-in account: its ways to sign in, its backup and its other devices. */
export default function useAccount() {
  const session = useAuthSession();
  const [me, setMe] = useState<MeResponse | null>(null);
  const [providers, setProviders] = useState<AuthProvidersResponse | null>(null);
  const [job, setJob] = useState<Job | null>(null);

  useEffect(() => {
    if (!session) return;
    let isActive = true;
    const load = async () => {
      // Offline the screen still works; it only can't name the ways to sign in.
      const [account, available] = await Promise.all([
        api.getMe().catch(() => null),
        fetchAuthProviders().catch(() => null),
      ]);
      if (!isActive) return;
      setMe(account);
      setProviders(available);
    };
    void load();
    return () => {
      isActive = false;
    };
  }, [session]);

  const run = async (which: Job, work: () => Promise<string | null>, failed: string) => {
    if (job) return;
    setJob(which);
    try {
      const text = await work();
      if (text) Toast.show({ text, variant: "success" });
    } catch {
      Toast.show({ text: `${failed} Check your connection and try again.`, variant: "error" });
    } finally {
      setJob(null);
    }
  };

  const link = async (provider: Linkable): Promise<string | null> => {
    const updated = provider === "apple" ? await linkAppleAccount() : await linkGoogleAccount();
    if (!updated) return null;
    setMe(updated);
    return `You can now sign in with ${NAMES[provider]}`;
  };

  const canLink: Linkable[] = [];
  if (session && me) {
    const linked = new Set(me.linkedProviders);
    if (!linked.has("apple") && (Platform.OS === "ios" || providers?.apple)) canLink.push("apple");
    if (!linked.has("google") && providers?.google) canLink.push("google");
  }

  return {
    isSignedIn: session !== null,
    linkedProviders: session ? me?.linkedProviders : undefined,
    job,
    canLink,
    backUp: () => run("backup", backUp, "Couldn't back up."),
    restore: () => run("restore", restoreBackup, "Couldn't restore your backup."),
    link: (provider: Linkable) => run(provider, () => link(provider), `Couldn't link ${NAMES[provider]}.`),
    signOutOthers: () => run("others", signOutOthers, "Couldn't sign out other devices."),
    signOut: async () => {
      await signOut();
      Toast.show({ text: "Signed out. Your data is still on this phone." });
    },
  };
}
