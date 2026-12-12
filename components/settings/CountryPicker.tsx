import { useMemo, useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { CheckIcon, GlobeIcon, MapPinIcon } from "lucide-react-native";
import ListRow from "@/components/ui/ListRow";
import ListSection from "@/components/ui/ListSection";
import PressableScale from "@/components/ui/PressableScale";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import TextInput from "@/components/ui/TextInput";
import { useTranslation } from "@/lib/i18n";
import { haptic } from "@/lib/ui/haptics";
import { minTouch, radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { type CountryInfo, getAllCountries, getCountryByCode } from "@/lib/units/countries";

const POPULAR_CODES = ["US", "IN", "GB", "CA", "AU", "DE", "FR", "JP", "BR", "MX", "AE"];

type Props = {
  selectedCode: string;
  onSelect: (country: CountryInfo) => void;
};


/** Current country card, search, popular chips, then the full list. */
export default function CountryPicker({ selectedCode, onSelect }: Props) {
  const { color } = useColors();
  const { t } = useTranslation();
  const systemLabel = (c: CountryInfo) => t(c.measurementSystem === "imperial" ? "units.imperial" : "units.metric");
  const [search, setSearch] = useState("");
  const all = useMemo(() => getAllCountries(), []);
  const selected = getCountryByCode(selectedCode);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return all;
    return all.filter(
      (c) => c.name.toLowerCase().includes(q) || c.code.toLowerCase().includes(q) || c.region.toLowerCase().includes(q),
    );
  }, [all, search]);

  const choose = (c: CountryInfo) => {
    if (c.code !== selectedCode) haptic.selection();
    onSelect(c);
  };

  return (
    <View style={styles.wrap}>
      <Text variant="subhead" tone="textSecondary" style={styles.heading}>
        {t("units.countryRegion")}
      </Text>
      <Surface style={styles.current}>
        <View style={[styles.badge, { backgroundColor: color("fill") }]}>
          <GlobeIcon size={20} strokeWidth={1.75} color={color("text")} />
        </View>
        <View style={styles.flex}>
          <Text variant="headline">{selected.name}</Text>
          <Text variant="caption" tone="textSecondary">
            {selected.region} · {selected.currencyCode} ({selected.currencySymbol}) · {systemLabel(selected)}
          </Text>
        </View>
      </Surface>

      <TextInput placeholder={t("units.searchCountries")} value={search} onChangeText={setSearch} autoCorrect={false} />

      {!search ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          {POPULAR_CODES.map((code) => {
            const c = getCountryByCode(code);
            const active = c.code === selectedCode;
            return (
              <PressableScale
                key={c.code}
                onPress={() => {
                  choose(c);
                }}
                accessibilityRole="radio"
                accessibilityState={{ selected: active }}
                style={[styles.chip, { backgroundColor: active ? color("accent") : color("surface") }]}
              >
                <MapPinIcon size={14} strokeWidth={2} color={active ? color("onAccent") : color("textSecondary")} />
                <Text variant="subhead" tone={active ? "onAccent" : "text"}>
                  {c.name}
                </Text>
              </PressableScale>
            );
          })}
        </ScrollView>
      ) : null}

      <ListSection>
        {filtered.map((c) => (
          <ListRow
            key={c.code}
            title={c.name}
            subtitle={`${c.code} · ${systemLabel(c)} · ${c.currencySymbol} (${c.currencyCode})`}
            chevron={false}
            trailing={
              c.code === selectedCode ? <CheckIcon size={20} strokeWidth={2.25} color={color("accent")} /> : undefined
            }
            onPress={() => {
              choose(c);
            }}
          />
        ))}
      </ListSection>
      {filtered.length === 0 ? (
        <Text variant="subhead" tone="textSecondary" style={styles.none}>
          {t("units.noCountries", { query: search.trim() })}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: space.md,
  },
  heading: {
    paddingHorizontal: space.xs,
  },
  current: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
  },
  badge: {
    width: minTouch,
    height: minTouch,
    borderRadius: radius.md,
    alignItems: "center",
    justifyContent: "center",
  },
  flex: {
    flex: 1,
    gap: 2,
  },
  chips: {
    gap: space.sm,
  },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
    paddingHorizontal: space.md,
    minHeight: minTouch,
    borderRadius: radius.full,
  },
  none: {
    textAlign: "center",
  },
});
