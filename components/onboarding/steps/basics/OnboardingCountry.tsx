import React, { useState, useMemo, useEffect } from "react";
import {
  StyleSheet,
  View,
  TouchableOpacity,
  ScrollView,
} from "react-native";
import { CheckIcon, SparklesIcon } from "lucide-react-native";

import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import Title from "@/components/ui/Title";
import Description from "@/components/ui/Description";
import TextInput from "@/components/ui/TextInput";
import getColor from "@/lib/ui/getColor";
import { useOnboardingContext } from "@/context/OnboardingContext";
import { useTranslation } from "@/lib/i18n";
import {
  getAllCountries,
  getCountryByCode,
  detectUserCountry,
  type CountryInfo,
} from "@/lib/units/countries";
import OnboardingStep from "../../OnboardingStep";
import useThemedStyles from "@/lib/ui/useThemedStyles";
import useLegacyColor from "@/lib/ui/useLegacyColor";

const POPULAR_COUNTRY_CODES = [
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

export default function OnboardingCountry() {
  const getColor = useLegacyColor();
  const styles = useThemedStyles(makeStyles);
  const { data, setData } = useOnboardingContext();
  const { t } = useTranslation();
  const [search, setSearch] = useState("");

  const allCountries = useMemo(() => getAllCountries(), []);

  // Ensure initial country is set if not already present
  useEffect(() => {
    if (!data.country) {
      const detected = detectUserCountry();
      setData((prev) => ({
        ...prev,
        country: detected.code,
        measurementSystem: detected.measurementSystem,
        height: detected.defaultHeight,
        weight: detected.defaultWeight,
        targetWeight: detected.defaultWeight,
        weightChangeRate:
          detected.measurementSystem === "imperial" ? 0.45 : 0.5,
      }));
    }
  }, [data.country, setData]);

  const selectedCode = data.country ?? detectUserCountry().code;
  const selectedCountry = useMemo(
    () => getCountryByCode(selectedCode),
    [selectedCode]
  );

  const filteredCountries = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return allCountries;
    return allCountries.filter(
      (c) =>
        c.name.toLowerCase().includes(query) ||
        c.code.toLowerCase().includes(query) ||
        c.region.toLowerCase().includes(query)
    );
  }, [allCountries, search]);

  const handleSelectCountry = (country: CountryInfo) => {
    setData((prev) => ({
      ...prev,
      country: country.code,
      measurementSystem: country.measurementSystem,
      height: country.defaultHeight,
      weight: country.defaultWeight,
      targetWeight: country.defaultWeight,
      weightChangeRate:
        country.measurementSystem === "imperial" ? 0.45 : 0.5,
    }));
  };

  return (
    <OnboardingStep title={t("onboarding.country.title")}>
      <View style={styles.container}>
        <Description style={styles.description}>
          {t("onboarding.country.description")}
        </Description>

        {/* Selected Country Hero Preview */}
        <Surface style={styles.selectedCard}>
          <View style={styles.selectedHeader}>
            <Text size="32" style={styles.flagEmoji}>
              {selectedCountry.flag}
            </Text>
            <View style={styles.selectedDetails}>
              <View style={styles.selectedNameRow}>
                <Title size="18">{selectedCountry.name}</Title>
                <View style={styles.autoBadge}>
                  <SparklesIcon size={12} color={getColor("primary")} />
                  <Text size="12" weight="600" color={getColor("primary")}>
                    {t("onboarding.country.selected")}
                  </Text>
                </View>
              </View>
              <Text size="12" color={getColor("mutedForeground")}>
                {selectedCountry.region} • Currency: {selectedCountry.currencyCode} ({selectedCountry.currencySymbol})
              </Text>
            </View>
          </View>

          <View style={styles.badgeRow}>
            <View
              style={[
                styles.unitBadge,
                selectedCountry.measurementSystem === "imperial"
                  ? styles.imperialBadge
                  : styles.metricBadge,
              ]}
            >
              <Text
                size="12"
                weight="600"
                color={
                  selectedCountry.measurementSystem === "imperial"
                    ? getColor("accent")
                    : getColor("success")
                }
              >
                {selectedCountry.measurementSystem === "imperial"
                  ? t("settings.imperialOption")
                  : t("settings.metricOption")}
              </Text>
            </View>
            <View style={styles.scaleBadge}>
              <Text size="12" weight="500" color={getColor("mutedForeground")}>
                Food Scale: {selectedCountry.scaleUnit}
              </Text>
            </View>
          </View>
        </Surface>

        {/* Search Bar */}
        <View style={styles.searchContainer}>
          <TextInput
            placeholder={t("onboarding.country.searchPlaceholder")}
            value={search}
            onChangeText={setSearch}
            autoCorrect={false}
          />
        </View>

        {/* Quick select chips for popular regions */}
        {!search && (
          <View style={styles.popularSection}>
            <Text size="12" weight="600" color={getColor("mutedForeground")}>
              {t("onboarding.country.popularCountries").toUpperCase()}
            </Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.popularRow}
            >
              {POPULAR_COUNTRY_CODES.map((code) => {
                const c = getCountryByCode(code);
                const isSelected = c.code === selectedCode;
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
          </View>
        )}

        {/* Scrollable list of countries */}
        <View style={styles.listContainer}>
          <Text size="12" weight="600" color={getColor("mutedForeground")}>
            {`${t("onboarding.country.allCountries").toUpperCase()} (${filteredCountries.length})`}
          </Text>
          <ScrollView
            style={styles.scrollView}
            nestedScrollEnabled
            showsVerticalScrollIndicator={false}
          >
            {filteredCountries.map((c) => {
              const isSelected = c.code === selectedCode;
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
                  <Text size="20" style={styles.itemFlag}>
                    {c.flag}
                  </Text>
                  <View style={styles.itemInfo}>
                    <Text size="14" weight="500">
                      {c.name}
                    </Text>
                    <Text size="12" color={getColor("mutedForeground")}>
                      {c.measurementSystem === "imperial"
                        ? t("settings.imperialOption")
                        : t("settings.metricOption")} • {c.currencySymbol} ({c.currencyCode})
                    </Text>
                  </View>
                  {isSelected && (
                    <CheckIcon size={18} color={getColor("primary")} />
                  )}
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>
      </View>
    </OnboardingStep>
  );
}

const makeStyles = () =>
  StyleSheet.create({
  container: {
    gap: 16,
    flex: 1,
  },
  description: {
    marginTop: -16,
    lineHeight: 20,
  },
  selectedCard: {
    padding: 16,
    gap: 12,
    borderWidth: 1.5,
    borderColor: getColor("primary", 0.4),
  },
  selectedHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  flagEmoji: {
    lineHeight: 36,
  },
  selectedDetails: {
    flex: 1,
    gap: 2,
  },
  selectedNameRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  autoBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 12,
    backgroundColor: getColor("primaryLight", 0.3),
  },
  badgeRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  unitBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  metricBadge: {
    backgroundColor: getColor("success", 0.12),
  },
  imperialBadge: {
    backgroundColor: getColor("accent", 0.12),
  },
  scaleBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    backgroundColor: getColor("muted", 0.6),
  },
  searchContainer: {
    marginTop: -4,
  },
  popularSection: {
    gap: 8,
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
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: getColor("secondary"),
    borderWidth: 1,
    borderColor: "transparent",
  },
  popularChipActive: {
    borderColor: getColor("primary"),
    backgroundColor: getColor("primaryLight", 0.25),
  },
  listContainer: {
    flex: 1,
    minHeight: 220,
    gap: 8,
  },
  scrollView: {
    maxHeight: 280,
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
  itemFlag: {
    width: 32,
    textAlign: "center",
  },
  itemInfo: {
    flex: 1,
    gap: 2,
  },
});
