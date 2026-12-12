import SettingsGroup from "@/components/settings/SettingsGroup";
import SettingsItem from "@/components/settings/SettingsItem";
import { SUPPORTED_LANGUAGES, useTranslation } from "@/lib/i18n";
import type { ProfileData } from "@/shared/domain";
import { Href, Link } from "expo-router";
import {
  BellIcon,
  GlobeIcon,
  HeartPulseIcon,
  PaletteIcon,
  SlidersHorizontalIcon,
} from "lucide-react-native";

type Props = {
  measurementSystem?: ProfileData["measurementSystem"];
};

/** App preferences group (language, units, notifications, health, appearance). */
export default function ProfilePreferencesSection({
  measurementSystem,
}: Props) {
  const { t, language, preference, systemLanguage } = useTranslation();

  return (
    <SettingsGroup title={t("profile.sections.preferences")}>
      <Link href={"/app/(settings)/language" as Href} asChild>
        <SettingsItem
          text={t("settings.language")}
          Icon={GlobeIcon}
          rightText={
            preference === "system"
              ? SUPPORTED_LANGUAGES[systemLanguage].nativeName
              : SUPPORTED_LANGUAGES[language].nativeName
          }
        />
      </Link>
      <Link href={"/app/(settings)/units" as Href} asChild>
        <SettingsItem
          text={t("settings.unitsAndRegion")}
          Icon={SlidersHorizontalIcon}
          rightText={
            measurementSystem === "imperial"
              ? t("settings.imperialOption")
              : t("settings.metricOption")
          }
        />
      </Link>
      <Link href={"/app/(settings)/notifications" as Href} asChild>
        <SettingsItem text={t("notificationSettings.title")} Icon={BellIcon} />
      </Link>
      <Link href={"/app/(settings)/health" as Href} asChild>
        <SettingsItem text={t("healthConnect.title")} Icon={HeartPulseIcon} />
      </Link>
      <Link href={"/app/(settings)/theme" as Href} asChild>
        <SettingsItem text={t("settings.appearance")} Icon={PaletteIcon} />
      </Link>
    </SettingsGroup>
  );
}
