import SettingsGroup from "@/components/settings/SettingsGroup";
import SettingsItem from "@/components/settings/SettingsItem";
import AlertDialog from "@/components/ui/AlertDialog";
import { accountLabel, type useAccount } from "@/lib/account/account";
import { useTranslation } from "@/lib/i18n";
import { openLegalPage } from "@/lib/legal";
import { useSubscription } from "@/lib/subscription/subscription";
import { Href, Link } from "expo-router";
import {
  CircleUserIcon,
  CrownIcon,
  FileTextIcon,
  MessageSquareIcon,
  ShieldIcon,
  Trash2Icon,
} from "lucide-react-native";

type Props = {
  account: ReturnType<typeof useAccount>;
  hidesUpsells: boolean;
  onResetData: () => void;
};

/** Account, subscription, legal links, and destructive device reset. */
export default function ProfileDataSection({
  account,
  hidesUpsells,
  onResetData,
}: Props) {
  const { t } = useTranslation();
  const subscription = useSubscription();

  return (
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
  );
}
