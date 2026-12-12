import { Href, useRouter } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { GlobeIcon } from "lucide-react-native";

import CountryPicker from "@/components/settings/CountryPicker";
import SingleSelectSection, {
  type SingleSelectOption,
} from "@/components/settings/SingleSelectSection";
import ListRow from "@/components/ui/ListRow";
import ListSection from "@/components/ui/ListSection";
import { Toast } from "@/components/ui/Toast";
import {
  ScreenFooter,
  ScreenFooterButton,
} from "@/components/ui/screen/ScreenFooter";
import {
  ScreenMain,
  ScreenMainScrollView,
  ScreenMainTitle,
} from "@/components/ui/screen/ScreenMain";
import { useProfile } from "@/lib/db/hooks";
import { space } from "@/lib/ui/tokens";
import { updateProfileData } from "@/lib/db/repositories/profileRepository";
import {
  getFirstDayOfWeekPreference,
  getTimeFormatPreference,
  setFirstDayOfWeekPreference,
  setTimeFormatPreference,
} from "@/lib/db/repositories/settingsRepository";
import { SUPPORTED_LANGUAGES, useTranslation } from "@/lib/i18n";
import {
  type CountryInfo,
  detectUserCountry,
  getCountryByCode,
} from "@/lib/units/countries";
import {
  type FirstDayOfWeekPreference,
  type TimeFormatPreference,
  formatTime,
  getDefaultFirstDayOfWeek,
  getDefaultTimeFormat,
  resolveFirstDayOfWeek,
  resolveTimeFormat,
} from "@/lib/units/temporal";
import { reschedule } from "@/lib/notifications/notifications";

type System = "metric" | "imperial";

type T = ReturnType<typeof useTranslation>["t"];

const dayKey = { 0: "sunday", 1: "monday", 6: "saturday" } as const;
const dayLabel = (t: T, day: 0 | 1 | 6) => t(`units.day.${dayKey[day]}`);
const clockLabel = (t: T, f: "12h" | "24h") => t(f === "12h" ? "units.clock12" : "units.clock24");

const systemOptions = (t: T): SingleSelectOption<System>[] => [
  { id: "metric", title: t("units.metric"), subtitle: t("units.metricSub") },
  { id: "imperial", title: t("units.imperial"), subtitle: t("units.imperialSub") },
];

const firstDayOptions = (
  t: T,
  country: string,
): SingleSelectOption<FirstDayOfWeekPreference>[] => [
  {
    id: "auto",
    title: t("units.automatic", { value: dayLabel(t, getDefaultFirstDayOfWeek(country)) }),
    subtitle: t("units.followsCountry"),
  },
  { id: "monday", title: t("units.day.monday"), subtitle: t("units.mondaySub") },
  { id: "sunday", title: t("units.day.sunday"), subtitle: t("units.sundaySub") },
  { id: "saturday", title: t("units.day.saturday"), subtitle: t("units.saturdaySub") },
];

const ROLLOVER_PRESETS = [
  { id: "0", minutes: 0, subKey: "units.dayRolloverMidnightSub" },
  { id: "240", minutes: 240, subKey: "units.dayRollover4amSub" },
  { id: "360", minutes: 360, subKey: "units.dayRollover6amSub" },
  { id: "480", minutes: 480, subKey: "units.dayRollover8amSub" },
  { id: "600", minutes: 600, subKey: "units.dayRollover10amSub" },
  { id: "720", minutes: 720, subKey: "units.dayRolloverNoonSub" },
] as const;

type RolloverId = (typeof ROLLOVER_PRESETS)[number]["id"];

function initialRolloverId(minutes?: number): RolloverId {
  const key = String(minutes ?? 0);
  return ROLLOVER_PRESETS.some((p) => p.id === key) ? (key as RolloverId) : "360";
}

const rolloverOptions = (t: T, clock: "12h" | "24h"): SingleSelectOption<RolloverId>[] =>
  ROLLOVER_PRESETS.map((preset) => ({
    id: preset.id,
    title:
      preset.minutes === 0
        ? t("units.dayRolloverMidnight")
        : formatTime(new Date(2000, 0, 1, Math.floor(preset.minutes / 60), preset.minutes % 60), { format: clock }),
    subtitle: t(preset.subKey),
  }));

const timeFormatOptions = (
  t: T,
  country: string,
): SingleSelectOption<TimeFormatPreference>[] => [
  {
    id: "auto",
    title: t("units.automatic", { value: clockLabel(t, getDefaultTimeFormat(country)) }),
    subtitle: t("units.followsCountry"),
  },
  { id: "12h", title: clockLabel(t, "12h"), subtitle: "2:30 PM" },
  { id: "24h", title: clockLabel(t, "24h"), subtitle: "14:30" },
];

export default function UnitsScreen() {
  const router = useRouter();
  const profile = useProfile();
  const { t, language, preference, systemLanguage } = useTranslation();

  const initialCountry = profile.data?.country ?? detectUserCountry().code;
  const [country, setCountry] = useState(initialCountry);
  const [system, setSystem] = useState<System>(
    profile.data?.measurementSystem ??
      getCountryByCode(initialCountry).measurementSystem,
  );
  const [firstDay, setFirstDay] = useState<FirstDayOfWeekPreference>(
    getFirstDayOfWeekPreference(),
  );
  const [timeFormat, setTimeFormat] = useState<TimeFormatPreference>(
    getTimeFormatPreference(),
  );
  const [dayRollover, setDayRollover] = useState<RolloverId>(() =>
    initialRolloverId(profile.data?.dayRolloverMinutes),
  );
  const resolvedClock = resolveTimeFormat(timeFormat, country);

  const languageLabel =
    preference === "system"
      ? `${t("settings.systemDefault")} (${SUPPORTED_LANGUAGES[systemLanguage].nativeName})`
      : SUPPORTED_LANGUAGES[language].nativeName;

  const selectCountry = (c: CountryInfo) => {
    setCountry(c.code);
    setSystem(c.measurementSystem);
  };

  const save = () => {
    if (profile.data) {
      updateProfileData({
        ...profile.data,
        country,
        measurementSystem: system,
        dayRolloverMinutes: Number(dayRollover),
      });
      void reschedule();
    }
    setFirstDayOfWeekPreference(firstDay);
    setTimeFormatPreference(timeFormat);

    const day = dayLabel(t, resolveFirstDayOfWeek(firstDay, country));
    const clock = clockLabel(t, resolveTimeFormat(timeFormat, country));
    Toast.show({
      text: t("units.saved", {
        summary: `${getCountryByCode(country).name}, ${t(system === "imperial" ? "units.imperial" : "units.metric")}, ${day}, ${clock}`,
      }),
      variant: "success",
    });
    if (router.canGoBack()) router.back();
    else router.replace("/app" as Href);
  };

  return (
    <ScreenMain edges={[]}>
      <ScreenMainScrollView
        safeAreaProps={{ edges: ["left", "right"] }}
      >
        <ScreenMainTitle
          description={t("units.description")}
        />

        <View style={styles.sections}>
          <ListSection>
            <ListRow
              icon={GlobeIcon}
              title={t("settings.language")}
              value={languageLabel}
              onPress={() => {
                router.push("/app/(settings)/language" as Href);
              }}
            />
          </ListSection>

          <SingleSelectSection
            title={t("units.measurementSystem")}
            options={systemOptions(t)}
            selected={system}
            onSelect={setSystem}
          />
          <SingleSelectSection
            title={t("units.firstDay")}
            options={firstDayOptions(t, country)}
            selected={firstDay}
            onSelect={setFirstDay}
          />
          <SingleSelectSection
            title={t("units.timeFormat")}
            options={timeFormatOptions(t, country)}
            selected={timeFormat}
            onSelect={setTimeFormat}
          />
          <SingleSelectSection
            title={t("units.dayRollover")}
            footer={t("units.dayRolloverFooter")}
            options={rolloverOptions(t, resolvedClock)}
            selected={dayRollover}
            onSelect={setDayRollover}
          />

          <CountryPicker selectedCode={country} onSelect={selectCountry} />
        </View>
      </ScreenMainScrollView>

      <ScreenFooter>
        <ScreenFooterButton onPress={save}>{t("common.save")}</ScreenFooterButton>
      </ScreenFooter>
    </ScreenMain>
  );
}

const styles = StyleSheet.create({
  sections: {
    gap: space.xl,
    paddingBottom: space.xl,
  },
});
