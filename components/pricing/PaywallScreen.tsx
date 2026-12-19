import { BookOpenIcon, CameraIcon, ChartLineIcon, ClockIcon, GlobeIcon } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import Button from "@/components/ui/Button";
import ErrorBanner from "@/components/ui/ErrorBanner";
import IconTile from "@/components/ui/IconTile";
import ListRow from "@/components/ui/ListRow";
import ListSection from "@/components/ui/ListSection";
import { ScreenFooter } from "@/components/ui/screen/ScreenFooter";
import { ScreenMain, ScreenMainScrollView } from "@/components/ui/screen/ScreenMain";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import Title from "@/components/ui/Title";
import { useNotificationSettings } from "@/lib/notifications/notifications";
import { space } from "@/lib/ui/tokens";
import { formatLocalDate } from "@/lib/units/temporal";
import PlanCard from "./PlanCard";
import RegionPickerSheet from "./RegionPickerSheet";
import usePaywall, { type PaywallParams } from "./usePaywall";

/** In the order of `proFeatures` in the pricing catalog. */
const FEATURE_LOOKS = [
  { family: "protein", icon: CameraIcon },
  { family: "carbs", icon: BookOpenIcon },
  { family: "water", icon: ClockIcon },
  { family: "fiber", icon: ChartLineIcon },
] as const;

/** Plans shown first; the rest follow under them. */
const ORDER = ["annual", "monthly", "intro", "squad"];

/** YU-11: what Pro gives, what it costs, and how to stop. No countdowns, nothing pre-ticked. */
export default function PaywallScreen(params: PaywallParams) {
  const paywall = usePaywall(params);
  const { entitlement, offering, selectedPlan, market, busy, restoring } = paywall;
  const hasReminders = useNotificationSettings().enabled;
  const { isPaid, expiresAt } = entitlement;
  const isBusy = busy || restoring;
  const plans = [...paywall.plans].sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind));

  const note =
    selectedPlan.billingMode === "prepaid_non_renewing"
      ? "Paid once. It ends on its own, nothing renews."
      : selectedPlan.trialDays > 0
        ? hasReminders
          ? "We'll remind you 2 days before it ends. Cancel in your store settings."
          : "Cancel in your store settings before it ends and pay nothing."
        : "Renews until you cancel in your store settings.";

  return (
    <ScreenMain edges={[]}>
      <ScreenMainScrollView safeAreaProps={{ edges: isPaid ? ["left", "right", "bottom"] : ["left", "right"] }}>
        <View style={styles.stack}>
          <Title size="question" accessibilityRole="header">
            {isPaid ? "You're on Ripe Pro" : "Spend less time planning, more time eating well"}
          </Title>
          {paywall.contextMessage && !isPaid ? (
            <Text tone="textSecondary">{paywall.contextMessage}</Text>
          ) : null}

          {isPaid ? (
            <Surface style={styles.active}>
              <Text weight="700" numeric>
                {expiresAt
                  ? `Active until ${formatLocalDate(new Date(expiresAt), { day: "numeric", month: "short", year: "numeric" })}`
                  : "Active"}
              </Text>
              <Text variant="subhead" tone="textSecondary" numeric>
                {`${entitlement.quota.remaining} of ${entitlement.quota.limit} AI scans and questions left today`}
              </Text>
            </Surface>
          ) : null}

          <ListSection>
            {offering.proFeatures.map((feature, i) => {
              const look = FEATURE_LOOKS[i % FEATURE_LOOKS.length];
              return (
                <View key={feature.title} accessible style={styles.feature}>
                  <IconTile family={look.family} icon={look.icon} size={40} />
                  <View style={styles.flex}>
                    <Text weight="600">{feature.title}</Text>
                    <Text variant="caption" tone="textSecondary">
                      {feature.detail}
                    </Text>
                  </View>
                </View>
              );
            })}
          </ListSection>

          {isPaid ? null : (
            <>
              <View style={styles.plans} accessibilityRole="radiogroup">
                {plans.map((plan) => (
                  <PlanCard
                    key={plan.skuId}
                    plan={plan}
                    selected={plan.skuId === selectedPlan.skuId}
                    onPress={() => {
                      paywall.selectPlan(plan);
                    }}
                  />
                ))}
              </View>
              {paywall.webCheckoutEnabled ? (
                <ListSection>
                  <ListRow
                    title="Pay on the web instead"
                    subtitle={market.webPaymentMethods.join(", ")}
                    disabled={isBusy}
                    onPress={() => {
                      void paywall.purchase(true);
                    }}
                  />
                </ListSection>
              ) : null}
            </>
          )}

          <ListSection>
            <ListRow
              icon={GlobeIcon}
              title="Prices for"
              value={`${market.label} · ${market.currencyCode}`}
              onPress={() => {
                paywall.setRegionSheetOpen(true);
              }}
            />
            <ListRow
              title={restoring ? "Checking…" : isPaid ? "Refresh my subscription" : "Restore purchases"}
              chevron={false}
              disabled={isBusy}
              onPress={() => {
                void paywall.restore();
              }}
            />
          </ListSection>

          {isPaid
            ? null
            : offering.trustNotes.map((line) => (
                <Text key={line} variant="caption" tone="textSecondary" style={styles.centered}>
                  {line}
                </Text>
              ))}
        </View>
      </ScreenMainScrollView>

      {isPaid ? null : (
        <ScreenFooter style={styles.footer}>
          {paywall.error ? <ErrorBanner message={paywall.error} onDismiss={paywall.clearError} /> : null}
          <Button
            size="lg"
            disabled={isBusy}
            onPress={() => {
              void paywall.purchase(false);
            }}
          >
            {busy ? "Opening checkout…" : selectedPlan.ctaLabel}
          </Button>
          <Text variant="caption" tone="textSecondary" style={styles.centered}>
            {note}
          </Text>
        </ScreenFooter>
      )}

      <RegionPickerSheet
        visible={paywall.regionSheetOpen}
        selectedMarketId={offering.marketId}
        hasOverride={paywall.hasOverride}
        onSelectCountry={paywall.selectRegion}
        onClose={() => {
          paywall.setRegionSheetOpen(false);
        }}
      />
    </ScreenMain>
  );
}

const styles = StyleSheet.create({
  stack: { gap: space.lg },
  active: { gap: space.xs },
  feature: { minHeight: 64, flexDirection: "row", alignItems: "center", gap: space.md, padding: space.md, paddingEnd: space.lg },
  flex: { flex: 1, minWidth: 0 },
  plans: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  centered: { textAlign: "center" },
  footer: { flexDirection: "column" },
});
