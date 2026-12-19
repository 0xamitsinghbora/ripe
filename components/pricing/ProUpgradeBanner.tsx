import { CrownIcon } from "lucide-react-native";
import { useRouter } from "expo-router";
import { StyleSheet, View } from "react-native";
import Button from "@/components/ui/Button";
import ListRow from "@/components/ui/ListRow";
import ListSection from "@/components/ui/ListSection";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import { useEntitlementState } from "@/lib/pricing/entitlementStore";
import { getPaywallOffering } from "@/shared/pricing/catalog";
import { space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";

/**
 * Profile subscription & quota status section with 1-tap entry to the Paywall.
 */
export function ProfileProSection() {
  const router = useRouter();
  const entitlement = useEntitlementState();
  const offering = getPaywallOffering(entitlement.countryCode);
  const hero = offering.plans[0];

  const statusText = entitlement.isPaid
    ? `Active · ${entitlement.quota.remaining}/${entitlement.quota.limit} AI today`
    : `${entitlement.quota.remaining}/${entitlement.quota.limit} AI ${
        entitlement.quota.window === "lifetime" ? "scans left" : "left today"
      }`;

  const subtitle = entitlement.isPaid
    ? "Unlimited swaps, recipes, batch prep & cloud sync"
    : offering.isTier3
      ? `Unlock 10 AI logs/day · from ${offering.plans.find((p) => p.kind === "intro")?.priceFormatted ?? hero.priceFormatted}`
      : `Start ${hero.trialDays}-day free trial · ${hero.monthlyEquivalentFormatted}`;

  return (
    <ListSection title="Ripe Pro">
      <ListRow
        icon={CrownIcon}
        title={entitlement.isPaid ? "Ripe Pro" : "Upgrade to Ripe Pro"}
        subtitle={subtitle}
        value={statusText}
        onPress={() => {
          router.push("/app/(settings)/pro");
        }}
      />
    </ListSection>
  );
}

/**
 * Inline upgrade banner shown when a user hits a Pro gate or exhausts free AI scans.
 */
export function ProUpgradeBanner({
  message,
  feature,
  reason = "quota",
}: {
  message: string;
  feature?: string;
  reason?: string;
}) {
  const router = useRouter();
  const { color } = useColors();

  return (
    <Surface style={styles.banner}>
      <View style={styles.bannerHeader}>
        <CrownIcon size={18} color={color("text")} />
        <Text weight="600" style={styles.bannerText}>
          {message}
        </Text>
      </View>
      <Button
        onPress={() => {
          router.push({
            pathname: "/app/(settings)/pro",
            params: { reason, ...(feature ? { feature } : {}) },
          });
        }}
      >
        See Ripe Pro
      </Button>
    </Surface>
  );
}

const styles = StyleSheet.create({
  banner: {
    gap: space.md,
  },
  bannerHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
  },
  bannerText: {
    flex: 1,
    minWidth: 0,
  },
});
