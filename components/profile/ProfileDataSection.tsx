import SettingsGroup from "@/components/settings/SettingsGroup";
import SettingsItem from "@/components/settings/SettingsItem";
import AlertDialog from "@/components/ui/AlertDialog";
import ErrorBanner from "@/components/ui/ErrorBanner";
import Skeleton from "@/components/ui/Skeleton";
import { accountLabel, type useAccount } from "@/lib/account/account";
import { useTranslation } from "@/lib/i18n";
import { openLegalPage } from "@/lib/legal";
import { useSubscription } from "@/lib/subscription/subscription";
import { radius, space } from "@/lib/ui/tokens";
import { Href, Link } from "expo-router";
import {
  CircleUserIcon,
  CrownIcon,
  DownloadIcon,
  FileTextIcon,
  MessageSquareIcon,
  ShieldIcon,
  Trash2Icon,
} from "lucide-react-native";
import { StyleSheet, View } from "react-native";

type Props = {
  account: ReturnType<typeof useAccount>;
  hidesUpsells: boolean;
  exporting: boolean;
  exportError?: string | null;
  onDismissExportError?: () => void;
  onExport: () => void;
  onResetData: () => void;
};

/** Account, subscription, data export, legal links, and destructive device reset. */
export default function ProfileDataSection({
  account,
  hidesUpsells,
  exporting,
  exportError,
  onDismissExportError,
  onExport,
  onResetData,
}: Props) {
  const { t } = useTranslation();
  const subscription = useSubscription();

  return (
    <View style={styles.wrap}>
      <SettingsGroup title={t("profile.sections.data")}>
        {/* Nothing to upgrade to while everything is free (the server's FREE_FOR_ALL). */}
        {/* Never upsold behind an eating-disorder or maternal safety gate. */}
        {!subscription?.freeForAll && !hidesUpsells ? (
          <Link href={"/app/paywall?source=profile" as Href} asChild>
            <SettingsItem
              text={t("pro.title")}
              Icon={CrownIcon}
              rightText={
                subscription?.isPro
                  ? subscription.periodType === "trial"
                    ? t("pro.trial")
                    : t("pro.active")
                  : t("pro.upgrade")
              }
            />
          </Link>
        ) : null}
        <Link href={"/app/(settings)/feedback" as Href} asChild>
          <SettingsItem text={t("feedback.title")} Icon={MessageSquareIcon} />
        </Link>
        <Link href={"/app/(settings)/account" as Href} asChild>
          <SettingsItem
            text={t("account.title")}
            Icon={CircleUserIcon}
            rightText={accountLabel(account) ?? t("account.backUp")}
          />
        </Link>
        <SettingsItem
          text={exporting ? t("dataExport.exporting") : t("dataExport.title")}
          Icon={DownloadIcon}
          disabled={exporting}
          trailing={exporting ? <Skeleton style={styles.exportSkeleton} /> : undefined}
          onPress={onExport}
        />
        <SettingsItem
          text={t("legal.privacy")}
          Icon={ShieldIcon}
          onPress={() => {
            openLegalPage("privacy");
          }}
        />
        <SettingsItem
          text={t("legal.terms")}
          Icon={FileTextIcon}
          onPress={() => {
            openLegalPage("terms");
          }}
        />
        <AlertDialog
          trigger={
            <SettingsItem
              destructive
              text={t("settings.resetData")}
              Icon={Trash2Icon}
            />
          }
          destructive
          title={t("settings.resetDataTitle")}
          description={t("settings.resetDataDescription")}
          onConfirm={onResetData}
        />
      </SettingsGroup>
      {exportError ? (
        <ErrorBanner
          message={exportError}
          actionLabel={t("dietPlan.tryAgain")}
          onAction={onExport}
          onDismiss={onDismissExportError}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: space.md,
  },
  exportSkeleton: {
    width: 48,
    height: 14,
    borderRadius: radius.full,
  },
});
