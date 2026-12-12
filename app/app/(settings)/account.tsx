import { useState } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { type Href, Link, useRouter } from "expo-router";
import { CloudIcon, LogInIcon, LogOutIcon, Trash2Icon } from "lucide-react-native";

import SettingsGroup from "@/components/settings/SettingsGroup";
import SettingsItem from "@/components/settings/SettingsItem";
import AlertDialog from "@/components/ui/AlertDialog";
import { Toast } from "@/components/ui/Toast";
import { ScreenMain, ScreenMainScrollView, ScreenMainTitle } from "@/components/ui/screen/ScreenMain";
import { accountLabel, deleteAccount, signOut, useAccount, useSyncStatus } from "@/lib/account/account";
import { ApiRequestError } from "@/lib/api/errors";
import { useTranslation } from "@/lib/i18n";
import { space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { isGuestAccount } from "@/shared/api";

/** Backup status, sign-in, sign-out and account deletion. */
export default function AccountScreen() {
  const router = useRouter();
  const { t } = useTranslation();
  const { color } = useColors();
  const account = useAccount();
  const sync = useSyncStatus();
  const [busy, setBusy] = useState(false);
  const isGuest = isGuestAccount(account);

  const syncText =
    sync.pending > 0 && sync.phase !== "syncing"
      ? t("account.sync.pending", { count: sync.pending })
      : t(`account.sync.${sync.phase}`);

  const leave = async (action: () => Promise<void>, doneText?: string) => {
    if (busy) return;
    setBusy(true);
    try {
      await action();
      if (doneText) Toast.show({ text: doneText, variant: "success" });
      if (router.canDismiss()) router.dismissAll();
      router.replace("/onboarding" as Href);
    } catch (error) {
      const offline = error instanceof ApiRequestError && error.isTransient;
      Toast.show({
        text: offline ? t("account.offline") : error instanceof Error ? error.message : t("account.offline"),
        variant: "error",
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScreenMain edges={[]}>
      <ScreenMainScrollView safeAreaProps={{ edges: ["left", "right", "bottom"] }}>
        <ScreenMainTitle
          title={isGuest ? t("account.guestTitle") : t("account.signedInAs", { email: accountLabel(account) ?? "" })}
          description={isGuest ? t("account.guestDescription") : t("account.signedInDescription")}
        />

        <View style={styles.groups}>
          <SettingsGroup>
            <SettingsItem text={syncText} Icon={CloudIcon} />
            {isGuest ? (
              <Link href={"/sign-in" as Href} asChild>
                <SettingsItem text={t("account.backUp")} Icon={LogInIcon} />
              </Link>
            ) : null}
          </SettingsGroup>

          {!isGuest ? (
            <SettingsGroup>
              <AlertDialog
                trigger={<SettingsItem text={t("account.signOut")} Icon={LogOutIcon} />}
                title={t("account.signOutTitle")}
                description={t("account.signOutDescription")}
                onConfirm={() => void leave(signOut)}
              />
            </SettingsGroup>
          ) : null}

          <SettingsGroup>
            <AlertDialog
              trigger={<SettingsItem destructive text={t("account.deleteAccount")} Icon={Trash2Icon} />}
              destructive
              title={t("account.deleteTitle")}
              description={t("account.deleteDescription")}
              onConfirm={() => void leave(deleteAccount, t("account.deleted"))}
            />
          </SettingsGroup>

          {busy ? (
            <ActivityIndicator color={color("textSecondary")} accessibilityLabel={t("common.loading")} />
          ) : null}
        </View>
      </ScreenMainScrollView>
    </ScreenMain>
  );
}

const styles = StyleSheet.create({
  groups: {
    gap: space.xl,
  },
});
