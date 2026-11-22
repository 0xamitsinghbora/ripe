import { StyleSheet, View, TouchableOpacity, ScrollView } from "react-native";
import { Href, useRouter } from "expo-router";
import { useState, useMemo } from "react";
import { CalendarIcon, CheckIcon, ClockIcon, GlobeIcon } from "lucide-react-native";

import Button from "@/components/ui/Button";
import Card from "@/components/ui/Card";
import Text from "@/components/ui/Text";
import Title from "@/components/ui/Title";
import TextInput from "@/components/ui/TextInput";
import { Toast } from "@/components/ui/Toast";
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
import {
  ScreenFooter,
  ScreenFooterButton,
} from "@/components/ui/screen/ScreenFooter";
import useScrollY from "@/lib/hooks/reanimated/useScrollY";
import getColor from "@/lib/ui/getColor";
import { useProfile } from "@/lib/db/hooks";
import { updateProfileData } from "@/lib/db/repositories/profileRepository";
import {
  getAllCountries,
  getCountryByCode,
  detectUserCountry,
  type CountryInfo,
} from "@/lib/units/countries";
import { useTranslation, SUPPORTED_LANGUAGES } from "@/lib/i18n";
import {
  getFirstDayOfWeekPreference,
  setFirstDayOfWeekPreference,
  getTimeFormatPreference,
  setTimeFormatPreference,
} from "@/lib/db/repositories/settingsRepository";
import {
  type FirstDayOfWeekPreference,
  type TimeFormatPreference,
  getDefaultFirstDayOfWeek,
  getFirstDayOfWeekLabel,
  getDefaultTimeFormat,
  resolveFirstDayOfWeek,
  resolveTimeFormat,
} from "@/lib/units/temporal";
import useThemedStyles from "@/lib/ui/useThemedStyles";
import useLegacyColor from "@/lib/ui/useLegacyColor";

type MeasurementOption = {
  system: "metric" | "imperial";
  title: string;
  subtitle: string;
  details: string;
};

const SYSTEM_OPTIONS: MeasurementOption[] = [
  {
    system: "metric",
    title: "Metric (kg, cm)",
    subtitle: "Kilograms, Centimeters & Grams",
    details: "Standard in Europe, Asia, Latin America, Australia & worldwide.",
  },
  {
    system: "imperial",
    title: "Imperial (lbs, ft)",
    subtitle: "Pounds, Feet & Inches, Ounces",
    details: "Standard in the United States, Canada, Liberia & Myanmar.",
  },
];

const POPULAR_CODES = [
  "US",
  "IN",
  "GB",
  "CA",
  "AU",
  "DE",
  "FR",
  "JP",
  "BR",
  "MX",
  "AE",
];

export default function UnitsScreen() {
  const getColor = useLegacyColor();
  const styles = useThemedStyles(makeStyles);
  const router = useRouter();
  const profile = useProfile();
  const { scrollY, onScroll } = useScrollY();
  const { t, language, preference, systemLanguage } = useTranslation();

  const currentCountryCode =
    profile.data?.country ?? detectUserCountry().code;
  const currentSystem =
    profile.data?.measurementSystem ??
    getCountryByCode(currentCountryCode).measurementSystem;

  const [selectedCountryCode, setSelectedCountryCode] =
    useState<string>(currentCountryCode);
  const [selectedSystem, setSelectedSystem] =
    useState<"metric" | "imperial">(currentSystem);
  const [selectedFirstDay, setSelectedFirstDay] =
    useState<FirstDayOfWeekPreference>(getFirstDayOfWeekPreference());
  const [selectedTimeFormat, setSelectedTimeFormat] =
    useState<TimeFormatPreference>(getTimeFormatPreference());
  const [search, setSearch] = useState("");

  const allCountries = useMemo(() => getAllCountries(), []);
  const selectedCountry = useMemo(
    () => getCountryByCode(selectedCountryCode),
    [selectedCountryCode]
  );

  const filteredCountries = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return allCountries;
    return allCountries.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.code.toLowerCase().includes(q) ||
        c.region.toLowerCase().includes(q)
    );
  }, [allCountries, search]);

  const handleSelectCountry = (country: CountryInfo) => {
    setSelectedCountryCode(country.code);
    setSelectedSystem(country.measurementSystem);
  };

  const handleSave = () => {
    if (profile.data) {
      updateProfileData({
        ...profile.data,
        country: selectedCountryCode,
        measurementSystem: selectedSystem,
      });
    }
    setFirstDayOfWeekPreference(selectedFirstDay);
    setTimeFormatPreference(selectedTimeFormat);

    const resolvedDayLabel = getFirstDayOfWeekLabel(
      resolveFirstDayOfWeek(selectedFirstDay, selectedCountryCode)
    );
    const resolvedTimeStr =
      resolveTimeFormat(selectedTimeFormat, selectedCountryCode) === "12h"
        ? "12-Hour"
        : "24-Hour";

    Toast.show({
      text: `Saved: ${selectedCountry.name} (${selectedSystem === "imperial" ? "Imperial" : "Metric"} • ${resolvedDayLabel} • ${resolvedTimeStr})`,
      variant: "success",
    });
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace("/app" as Href);
    }
  };

  return (
    <ScreenMain edges={[]}>
      <ScreenHeader scrollY={scrollY}>
        <ScreenHeaderBackButton />
        <ScreenHeaderTitle revealOnScroll title="Units & Region" />
      </ScreenHeader>

      <ScreenMainScrollView
        scrollViewProps={{ onScroll }}
        safeAreaProps={{ edges: ["left", "right"] }}
      >
        <ScreenMainTitle
          title={t("settings.unitsAndRegion")}
          description="Customize your country region and measurement units for height, weight, body measurements, and kitchen scale tracking."
        />

        {/* App Language Selector */}
        <View style={styles.section}>
          <Text size="12" weight="700" color={getColor("mutedForeground")}>
            {t("settings.language").toUpperCase()}
          </Text>
          <Button
            variant="base"
            size="base"
            onPress={() => {
              router.push("/app/(settings)/language" as Href);
            }}
          >
            <Card style={styles.languageCard}>
              <View style={styles.languageCardLeft}>
                <GlobeIcon size={20} color={getColor("primary")} />
                <View style={styles.cardText}>
                  <Text weight="600">{t("settings.language")}</Text>
                  <Text size="14" color={getColor("mutedForeground")}>
                    {preference === "system"
                      ? `${t("settings.systemDefault")} (${SUPPORTED_LANGUAGES[systemLanguage]?.nativeName ?? "English"})`
                      : `${SUPPORTED_LANGUAGES[language]?.flag ?? "🇺🇸"} ${SUPPORTED_LANGUAGES[language]?.nativeName ?? "English"}`}
                  </Text>
                </View>
              </View>
              <Text size="14" color={getColor("primary")} weight="600">
                {t("common.edit")}
              </Text>
            </Card>
          </Button>
        </View>

        {/* Measurement System Selector */}
        <View style={styles.section}>
          <Text size="12" weight="700" color={getColor("mutedForeground")}>
            MEASUREMENT SYSTEM
          </Text>
          <View style={styles.systemOptions}>
            {SYSTEM_OPTIONS.map((option) => {
              const isSelected = option.system === selectedSystem;
              return (
                <Button
                  key={`measurement-system-${option.system}`}
                  variant="base"
                  size="base"
                  onPress={() => {
                    setSelectedSystem(option.system);
                  }}
                >
                  <Card
                    style={[
                      styles.card,
                      isSelected && styles.cardSelected,
                    ]}
                  >
                    <View style={styles.cardText}>
                      <Text weight="600">{option.title}</Text>
                      <Text size="14" color={getColor("mutedForeground")}>
                        {option.subtitle}
                      </Text>
                      <Text size="12" color={getColor("mutedForeground")}>
                        {option.details}
                      </Text>
                    </View>
                    {isSelected && (
                      <CheckIcon size={20} color={getColor("primary")} />
                    )}
                  </Card>
                </Button>
              );
            })}
          </View>
        </View>

        {/* First Day of Week Calibration */}
        <View style={styles.section}>
          <Text size="12" weight="700" color={getColor("mutedForeground")}>
            FIRST DAY OF THE WEEK
          </Text>
          <View style={styles.systemOptions}>
            {[
              {
                id: "auto" as const,
                title: `Auto (${getFirstDayOfWeekLabel(getDefaultFirstDayOfWeek(selectedCountryCode))})`,
                subtitle: "Determined automatically by country conventions",
                details: "Standard workweek alignment for day selectors & weekly stats.",
              },
              {
                id: "monday" as const,
                title: "Monday",
                subtitle: "ISO 8601 Standard",
                details: "Default in UK, Continental Europe, Australia & worldwide standard.",
              },
              {
                id: "sunday" as const,
                title: "Sunday",
                subtitle: "Traditional American & Asian",
                details: "Standard in the United States, Canada, Japan, India & Colombia.",
              },
              {
                id: "saturday" as const,
                title: "Saturday",
                subtitle: "Middle Eastern Standard",
                details: "Standard in UAE, Saudi Arabia, Egypt, Kuwait & Qatar.",
              },
            ].map((option) => {
              const isSelected = option.id === selectedFirstDay;
              return (
                <Button
                  key={`first-day-${option.id}`}
                  variant="base"
                  size="base"
                  onPress={() => setSelectedFirstDay(option.id)}
                >
                  <Card style={[styles.card, isSelected && styles.cardSelected]}>
                    <View style={styles.cardText}>
                      <Text weight="600">{option.title}</Text>
                      <Text size="14" color={getColor("mutedForeground")}>
                        {option.subtitle}
                      </Text>
                      <Text size="12" color={getColor("mutedForeground")}>
                        {option.details}
                      </Text>
                    </View>
                    {isSelected && (
                      <CheckIcon size={20} color={getColor("primary")} />
                    )}
                  </Card>
                </Button>
              );
            })}
          </View>
        </View>

        {/* Time Format (12-Hour vs 24-Hour) */}
        <View style={styles.section}>
          <Text size="12" weight="700" color={getColor("mutedForeground")}>
            TIME FORMAT (CLOCK)
          </Text>
          <View style={styles.systemOptions}>
            {[
              {
                id: "auto" as const,
                title: `Auto (${getDefaultTimeFormat(selectedCountryCode) === "12h" ? "12-Hour AM/PM" : "24-Hour 14:30"})`,
                subtitle: "Determined automatically by country conventions",
                details: "Applies to meal logging and workout timeline clocks.",
              },
              {
                id: "12h" as const,
                title: "12-Hour (AM/PM)",
                subtitle: "e.g. 2:30 PM, 8:45 AM",
                details: "Standard in US, UK, Canada, Australia, India & Philippines.",
              },
              {
                id: "24h" as const,
                title: "24-Hour (14:30)",
                subtitle: "e.g. 14:30, 08:45",
                details: "Standard in Europe, Latin America & global international systems.",
              },
            ].map((option) => {
              const isSelected = option.id === selectedTimeFormat;
              return (
                <Button
                  key={`time-format-${option.id}`}
                  variant="base"
                  size="base"
                  onPress={() => setSelectedTimeFormat(option.id)}
                >
                  <Card style={[styles.card, isSelected && styles.cardSelected]}>
                    <View style={styles.cardText}>
                      <Text weight="600">{option.title}</Text>
                      <Text size="14" color={getColor("mutedForeground")}>
                        {option.subtitle}
                      </Text>
                      <Text size="12" color={getColor("mutedForeground")}>
                        {option.details}
                      </Text>
                    </View>
                    {isSelected && (
                      <CheckIcon size={20} color={getColor("primary")} />
                    )}
                  </Card>
                </Button>
              );
            })}
          </View>
        </View>

        {/* Selected Country Active Card */}
        <View style={styles.section}>
          <Text size="12" weight="700" color={getColor("mutedForeground")}>
            COUNTRY / REGION
          </Text>
          <Card style={styles.selectedCountryCard}>
            <Text size="32">{selectedCountry.flag}</Text>
            <View style={styles.selectedCountryDetails}>
              <Title size="16">{selectedCountry.name}</Title>
              <Text size="12" color={getColor("mutedForeground")}>
                {selectedCountry.region} • Currency: {selectedCountry.currencyCode} ({selectedCountry.currencySymbol}) • Default: {selectedCountry.measurementSystem}
              </Text>
            </View>
          </Card>

          {/* Search Bar */}
          <TextInput
            placeholder="Search all countries & territories..."
            value={search}
            onChangeText={setSearch}
            autoCorrect={false}
          />

          {/* Quick select chips */}
          {!search && (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.popularRow}
            >
              {POPULAR_CODES.map((code) => {
                const c = getCountryByCode(code);
                const isSelected = c.code === selectedCountryCode;
                return (
                  <TouchableOpacity
                    key={`popular-${c.code}`}
                    style={[
                      styles.popularChip,
                      isSelected && styles.popularChipActive,
                    ]}
                    onPress={() => {
                      handleSelectCountry(c);
                    }}
                    activeOpacity={0.75}
                  >
                    <Text size="16">{c.flag}</Text>
                    <Text
                      size="12"
                      weight={isSelected ? "600" : "500"}
                      color={
                        isSelected
                          ? getColor("primary")
                          : getColor("foreground")
                      }
                    >
                      {c.name}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          )}

          {/* Country List */}
          <View style={styles.countryList}>
            {filteredCountries.map((c) => {
              const isSelected = c.code === selectedCountryCode;
              return (
                <TouchableOpacity
                  key={`country-item-${c.code}`}
                  style={[
                    styles.countryItem,
                    isSelected && styles.countryItemActive,
                  ]}
                  onPress={() => {
                    handleSelectCountry(c);
                  }}
                  activeOpacity={0.7}
                >
                  <Text size="20">{c.flag}</Text>
                  <View style={styles.countryItemInfo}>
                    <Text size="14" weight="500">
                      {c.name}
                    </Text>
                    <Text size="12" color={getColor("mutedForeground")}>
                      {c.measurementSystem === "imperial"
                        ? "Imperial (lbs, ft)"
                        : "Metric (kg, cm)"} • {c.currencySymbol} ({c.currencyCode})
                    </Text>
                  </View>
                  {isSelected && (
                    <CheckIcon size={18} color={getColor("primary")} />
                  )}
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      </ScreenMainScrollView>

      <ScreenFooter>
        <ScreenFooterButton onPress={handleSave}>Save Preferences</ScreenFooterButton>
      </ScreenFooter>
    </ScreenMain>
  );
}

const makeStyles = () =>
  StyleSheet.create({
  section: {
    gap: 12,
  },
  systemOptions: {
    gap: 10,
  },
  card: {
    padding: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    width: "100%",
    borderWidth: 1,
    borderColor: "transparent",
  },
  cardSelected: {
    borderColor: getColor("primary"),
    backgroundColor: getColor("primaryLight", 0.15),
  },
  cardText: {
    gap: 4,
    flex: 1,
  },
  selectedCountryCard: {
    padding: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderWidth: 1.5,
    borderColor: getColor("primary", 0.5),
  },
  selectedCountryDetails: {
    flex: 1,
    gap: 2,
  },
  popularRow: {
    gap: 8,
    paddingVertical: 2,
  },
  popularChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: getColor("secondary"),
    borderWidth: 1,
    borderColor: "transparent",
  },
  popularChipActive: {
    borderColor: getColor("primary"),
    backgroundColor: getColor("primaryLight", 0.25),
  },
  countryList: {
    gap: 2,
    paddingBottom: 20,
  },
  countryItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderRadius: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: getColor("muted"),
  },
  countryItemActive: {
    backgroundColor: getColor("primaryLight", 0.15),
  },
  countryItemInfo: {
    flex: 1,
    gap: 2,
  },
  languageCard: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: 16,
    gap: 16,
  },
  languageCardLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    flex: 1,
  },
});
