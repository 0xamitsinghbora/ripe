import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { type Href, Link, useRouter } from "expo-router";
import { CloudIcon, LogInIcon, LogOutIcon, Trash2Icon } from "lucide-react-native";

import SettingsGroup from "@/components/settings/SettingsGroup";
import SettingsItem from "@/components/settings/SettingsItem";
import AlertDialog from "@/components/ui/AlertDialog";
import Text from "@/components/ui/Text";
import { Toast } from "@/components/ui/Toast";
import { ScreenHeader, ScreenHeaderBackButton, ScreenHeaderTitle } from "@/components/ui/screen/ScreenHeader";
import { ScreenMain, ScreenMainScrollView, ScreenMainTitle } from "@/components/ui/screen/ScreenMain";
import { accountLabel, deleteAccount, signOut, useAccount, useSyncStatus } from "@/lib/account/account";
import { ApiRequestError } from "@/lib/api/errors";
import useScrollY from "@/lib/hooks/reanimated/useScrollY";
import { useTranslation } from "@/lib/i18n";
import { isGuestAccount } from "@/shared/api";

/** Backup status, sign-in, sign-out and account deletion. */
export default function AccountScreen() {
  const router = useRouter();
  const { t } = useTranslation();
  const { scrollY, onScroll } = useScrollY();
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
      <ScreenHeader scrollY={scrollY}>
        <ScreenHeaderBackButton />
        <ScreenHeaderTitle revealOnScroll title={t("account.title")} />
      </ScreenHeader>

      <ScreenMainScrollView scrollViewProps={{ onScroll }} safeAreaProps={{ edges: ["left", "right"] }}>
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
            <Text variant="caption" tone="textSecondary" style={styles.busy}>
              …
            </Text>
          ) : null}
        </View>
      </ScreenMainScrollView>
    </ScreenMain>
  );
}

const styles = StyleSheet.create({
  groups: {
    gap: 24,
  },
  busy: {
    textAlign: "center",
  },
});
