import { CheckIcon, RotateCcwIcon } from "lucide-react-native";
import { ScrollView, StyleSheet, View } from "react-native";
import Button from "@/components/ui/Button";
import ModalSheet from "@/components/ui/ModalSheet";
import PressableRow from "@/components/ui/PressableRow";
import Text from "@/components/ui/Text";
import { haptic } from "@/lib/ui/haptics";
import { minTouch, radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import {
  ALL_PRICING_MARKETS,
  formatMoney,
  type PricingMarketId,
} from "@/shared/pricing/catalog";

type Props = {
  visible: boolean;
  selectedMarketId: PricingMarketId;
  hasOverride: boolean;
  onSelectCountry: (countryCode: string | null) => void;
  onClose: () => void;
};

/**
 * Lets users or QA switch/preview localized store pricing across all rollout markets.
 */
export default function RegionPickerSheet({
  visible,
  selectedMarketId,
  hasOverride,
  onSelectCountry,
  onClose,
}: Props) {
  const { color } = useColors();

  return (
    <ModalSheet visible={visible} onClose={onClose} style={styles.sheet}>
      <View style={styles.header}>
        <View style={styles.headerText}>
          <Text variant="title2">Pricing region</Text>
          <Text variant="subhead" tone="textSecondary">
            Local currency & billing options by country.
          </Text>
        </View>
        {hasOverride ? (
          <Button
            size="sm"
            variant="ghost"
            icon={<RotateCcwIcon size={14} color={color("accent")} />}
            onPress={() => {
              onSelectCountry(null);
              onClose();
            }}
          >
            Auto
          </Button>
        ) : null}
      </View>

      <ScrollView
        style={styles.list}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.listContent}
      >
        {ALL_PRICING_MARKETS.map((market) => {
          const active = market.id === selectedMarketId;
          const heroPrice = formatMoney(market.annualPrice, market);
          return (
            <PressableRow
              key={market.id}
              onPress={() => {
                haptic.selection();
                onSelectCountry(market.countryCodes[0]);
                onClose();
              }}
              style={[
                styles.row,
                {
                  backgroundColor: active ? color("accentSoft") : color("fill"),
                  borderColor: active ? color("accent") : "transparent",
                },
              ]}
            >
              <View style={styles.rowText}>
                <Text variant="body" weight="600" numberOfLines={1}>
                  {market.label}
                </Text>
                <Text variant="caption" tone="textSecondary" numberOfLines={1}>
                  {`${market.currencyCode} · ${heroPrice}/yr`}
                </Text>
              </View>
              {active ? <CheckIcon size={18} strokeWidth={2.5} color={color("accent")} /> : null}
            </PressableRow>
          );
        })}
      </ScrollView>
    </ModalSheet>
  );
}

const styles = StyleSheet.create({
  sheet: {
    gap: space.md,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space.sm,
  },
  headerText: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  list: {
    maxHeight: 380,
  },
  listContent: {
    gap: space.xs,
    paddingBottom: space.sm,
  },
  row: {
    minHeight: minTouch,
    borderRadius: radius.md,
    borderCurve: "continuous",
    borderWidth: 1.5,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space.md,
  },
  rowText: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
});
