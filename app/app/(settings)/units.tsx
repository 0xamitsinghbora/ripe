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
  ScreenHeader,
  ScreenHeaderBackButton,
  ScreenHeaderTitle,
} from "@/components/ui/screen/ScreenHeader";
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
import useScrollY from "@/lib/hooks/reanimated/useScrollY";
import { SUPPORTED_LANGUAGES, useTranslation } from "@/lib/i18n";
import {
  type CountryInfo,
  detectUserCountry,
  getCountryByCode,
} from "@/lib/units/countries";
import {
  type FirstDayOfWeekPreference,
  type TimeFormatPreference,
  getDefaultFirstDayOfWeek,
  getDefaultTimeFormat,
  getFirstDayOfWeekLabel,
  resolveFirstDayOfWeek,
  resolveTimeFormat,
} from "@/lib/units/temporal";

type System = "metric" | "imperial";

const SYSTEM_OPTIONS: SingleSelectOption<System>[] = [
  { id: "metric", title: "Metric", subtitle: "Kilograms, centimeters, grams" },
  {
    id: "imperial",
    title: "Imperial",
    subtitle: "Pounds, feet & inches, ounces",
  },
];

const firstDayOptions = (
  country: string,
): SingleSelectOption<FirstDayOfWeekPreference>[] => [
  {
    id: "auto",
    title: `Automatic (${getFirstDayOfWeekLabel(getDefaultFirstDayOfWeek(country))})`,
    subtitle: "Follows your country",
  },
  {
    id: "monday",
    title: "Monday",
    subtitle: "ISO standard; UK, Europe, Australia",
  },
  { id: "sunday", title: "Sunday", subtitle: "US, Canada, Japan, India" },
  { id: "saturday", title: "Saturday", subtitle: "UAE, Saudi Arabia, Egypt" },
];

const timeFormatOptions = (
  country: string,
): SingleSelectOption<TimeFormatPreference>[] => [
  {
    id: "auto",
    title: `Automatic (${getDefaultTimeFormat(country) === "12h" ? "12-hour" : "24-hour"})`,
    subtitle: "Follows your country",
  },
  { id: "12h", title: "12-hour", subtitle: "2:30 PM" },
  { id: "24h", title: "24-hour", subtitle: "14:30" },
];

export default function UnitsScreen() {
  const router = useRouter();
  const profile = useProfile();
  const { scrollY, onScroll } = useScrollY();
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
      });
    }
    setFirstDayOfWeekPreference(firstDay);
    setTimeFormatPreference(timeFormat);

    const day = getFirstDayOfWeekLabel(
      resolveFirstDayOfWeek(firstDay, country),
    );
    const clock =
      resolveTimeFormat(timeFormat, country) === "12h" ? "12-hour" : "24-hour";
    Toast.show({
      text: `Saved · ${getCountryByCode(country).name}, ${system === "imperial" ? "Imperial" : "Metric"}, ${day}, ${clock}`,
      variant: "success",
    });
    if (router.canGoBack()) router.back();
    else router.replace("/app" as Href);
  };

  return (
    <ScreenMain edges={[]}>
      <ScreenHeader scrollY={scrollY}>
        <ScreenHeaderBackButton />
        <ScreenHeaderTitle
          revealOnScroll
          title={t("settings.unitsAndRegion")}
        />
      </ScreenHeader>

      <ScreenMainScrollView
        scrollViewProps={{ onScroll }}
        safeAreaProps={{ edges: ["left", "right"] }}
      >
        <ScreenMainTitle
          title={t("settings.unitsAndRegion")}
          description="Your country sets sensible defaults for units, week start and clock. Change any of them below."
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
            title="Measurement system"
            options={SYSTEM_OPTIONS}
            selected={system}
            onSelect={setSystem}
          />
          <SingleSelectSection
            title="First day of the week"
            options={firstDayOptions(country)}
            selected={firstDay}
            onSelect={setFirstDay}
          />
          <SingleSelectSection
            title="Time format"
            options={timeFormatOptions(country)}
            selected={timeFormat}
            onSelect={setTimeFormat}
          />

          <CountryPicker selectedCode={country} onSelect={selectCountry} />
        </View>
      </ScreenMainScrollView>

      <ScreenFooter>
        <ScreenFooterButton onPress={save}>Save</ScreenFooterButton>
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
