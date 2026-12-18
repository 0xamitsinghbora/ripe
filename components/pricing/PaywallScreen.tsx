import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import {
  CameraIcon,
  CheckIcon,
  ChefHatIcon,
  CloudIcon,
  CrownIcon,
  GlobeIcon,
  ShieldCheckIcon,
  UsersIcon,
  ZapIcon,
} from "lucide-react-native";
import { useRouter } from "expo-router";
import Button from "@/components/ui/Button";
import ErrorBanner from "@/components/ui/ErrorBanner";
import PressableScale from "@/components/ui/PressableScale";
import SafeArea from "@/components/ui/SafeArea";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import Title from "@/components/ui/Title";
import { Toast } from "@/components/ui/Toast";
import * as api from "@/lib/api/client";
import { trackEvent } from "@/lib/analytics";
import { useAuthSession } from "@/lib/auth/authClient";
import { openAuthSheet } from "@/lib/auth/authModalBus";
import { useProfile } from "@/lib/db/hooks";
import { useEntitlementState } from "@/lib/pricing/entitlementStore";
import {
  loadPaywallData,
  purchasePaywallPlan,
  restorePaywallPurchases,
  type LoadedPaywallData,
  type ResolvedPaywallPlan,
} from "@/lib/pricing/purchases";
import { usePricingCountryCode } from "@/lib/pricing/region";
import { haptic } from "@/lib/ui/haptics";
import safeGoBack from "@/lib/ui/safeGoBack";
import { continuousCurve, gutter, minTouch, radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import {
  getPaywallOffering,
  resolvePricingMarket,
  type SkuId,
} from "@/shared/pricing/catalog";
import RegionPickerSheet from "./RegionPickerSheet";

type Props = {
  reason?: string;
  feature?: string;
  checkoutStatus?: string;
};

const FEATURE_ICONS = [CameraIcon, ZapIcon, ChefHatIcon, CloudIcon] as const;

export default function PaywallScreen({ reason, feature, checkoutStatus }: Props) {
  const router = useRouter();
  const { color } = useColors();
  const profileCountry = useProfile().data?.country;
  const session = useAuthSession();
  const entitlement = useEntitlementState();
  const { countryCode, market, hasOverride, setCountryOverride } =
    usePricingCountryCode(profileCountry);

  const [paywallData, setPaywallData] = useState<LoadedPaywallData>(() => {
    const initial = getPaywallOffering(countryCode);
    return {
      offering: initial,
      plans: initial.plans,
      providers: { revenuecat: false, stripe: false, razorpay: false },
      nativeStoreReady: false,
    };
  });
  const [selectedSku, setSelectedSku] = useState<SkuId>(() => {
    const def = paywallData.plans.find((p) => p.isDefaultSelected) ?? paywallData.plans[0];
    return def.skuId;
  });
  const [busy, setBusy] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [regionSheetOpen, setRegionSheetOpen] = useState(false);

  const refreshPaywall = useCallback(async (code: string) => {
    const loaded = await loadPaywallData(code);
    setPaywallData(loaded);
    setSelectedSku((prev) => {
      if (loaded.plans.some((p) => p.skuId === prev)) return prev;
      return (loaded.plans.find((p) => p.isDefaultSelected) ?? loaded.plans[0]).skuId;
    });
  }, []);

  useEffect(() => {
    void refreshPaywall(countryCode);
  }, [countryCode, refreshPaywall]);

  const { refresh: refreshEntitlement } = entitlement;
  const checkoutHandledRef = useRef(false);
  useEffect(() => {
    if (checkoutStatus !== "success" || checkoutHandledRef.current) return;
    checkoutHandledRef.current = true;
    void refreshEntitlement().then(() => {
      Toast.show({ text: "Welcome to Ripe Pro!", variant: "success" });
    });
  }, [checkoutStatus, refreshEntitlement]);

  const offering = paywallData.offering;
  const plans = paywallData.plans;
  const paywallViewedRef = useRef(false);
  useEffect(() => {
    if (paywallViewedRef.current) return;
    paywallViewedRef.current = true;
    trackEvent("paywall_viewed", {
      reason,
      feature,
      country_code: countryCode,
      is_tier3: offering.isTier3,
      is_paid: entitlement.isPaid,
    });
  }, [countryCode, entitlement.isPaid, feature, offering.isTier3, reason]);
  const selectedPlan = useMemo<ResolvedPaywallPlan>(
    () => plans.find((p) => p.skuId === selectedSku) ?? plans[0],
    [plans, selectedSku],
  );

  const webCheckoutEnabled =
    offering.preferredWebProvider === "razorpay"
      ? paywallData.providers.razorpay
      : paywallData.providers.stripe;

  const contextMessage = useMemo(() => {
    if (feature === "batch_prep") {
      return "Sunday batch prep timelines are part of Ripe Pro.";
    }
    if (feature === "craving") {
      return "AI craving & Reels recipe imports unlock with Ripe Pro.";
    }
    if (feature === "coach") {
      return "You've reached your free AI coach allowance. Unlock 10 AI calls/day with Ripe Pro.";
    }
    if (reason === "quota") {
      return offering.isTier3
        ? "You've used your free AI scans. Unlock daily AI logging with a prepaid UPI pass."
        : "You've used all 3 lifetime free AI meal scans. Start your 14-day free trial to continue.";
    }
    return null;
  }, [feature, offering.isTier3, reason]);

  const handleSelectRegion = useCallback(
    (code: string | null) => {
      setCountryOverride(code);
      if (code && session?.token) {
        void api.updateUserRegion(code).then(() => entitlement.refresh()).catch(() => undefined);
      }
    },
    [entitlement, session?.token, setCountryOverride],
  );

  const handlePurchase = async (preferWebCheckout = false) => {
    if (busy || restoring) return;
    setBusy(true);
    setError(null);
    const channel: "native_iap" | "web_checkout" =
      !preferWebCheckout && selectedPlan.rcPackage ? "native_iap" : "web_checkout";
    trackEvent("checkout_started", {
      sku_id: selectedPlan.skuId,
      channel,
      country_code: countryCode,
    });
    try {
      const result = await purchasePaywallPlan({
        plan: selectedPlan,
        countryCode,
        preferWebCheckout,
      });
      trackEvent("checkout_completed", {
        sku_id: selectedPlan.skuId,
        channel,
        status: result.status,
      });
      if (result.status === "purchased") {
        await entitlement.refresh();
        haptic.success();
        Toast.show({ text: "Ripe Pro is now active!", variant: "success" });
        safeGoBack(router, "/app/(tabs)/profile");
      } else if (result.status === "opened_web_checkout") {
        Toast.show({ text: "Complete checkout in your browser, then return to Ripe.", variant: "default" });
      } else if (result.status === "auth_required") {
        openAuthSheet({
          reason: result.message,
          onSignedIn: () => {
            void entitlement.refresh();
          },
        });
      } else if (result.status === "unavailable") {
        setError(result.message);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Purchase could not be completed.");
    } finally {
      setBusy(false);
    }
  };

  const handleRestore = async () => {
    if (busy || restoring) return;
    setRestoring(true);
    setError(null);
    try {
      const res = await restorePaywallPurchases();
      trackEvent("purchases_restored", { is_paid: res.isPaid });
      await entitlement.refresh();
      if (res.isPaid) {
        haptic.success();
        Toast.show({ text: "Ripe Pro subscription restored.", variant: "success" });
        safeGoBack(router, "/app/(tabs)/profile");
      } else {
        Toast.show({ text: "No active Ripe Pro subscription found.", variant: "default" });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not restore purchases right now.");
    } finally {
      setRestoring(false);
    }
  };

  const marketDetails = resolvePricingMarket(countryCode);

  return (
    <SafeArea edges={["left", "right", "bottom"]} style={styles.screen}>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.topMetaRow}>
          <View
            style={[
              styles.proPill,
              continuousCurve,
              { backgroundColor: color("accentSoft"), borderColor: color("accent", 0.35) },
            ]}
          >
            <CrownIcon size={14} color={color("accent")} />
            <Text variant="overline" style={{ color: color("accent") }}>
              {entitlement.isPaid ? "RIPE PRO ACTIVE" : "RIPE PRO"}
            </Text>
          </View>

          <PressableScale
            onPress={() => {
              setRegionSheetOpen(true);
            }}
            accessibilityRole="button"
            accessibilityLabel={`Pricing region ${market.label}`}
            style={[
              styles.regionChip,
              continuousCurve,
              { backgroundColor: color("surface"), borderColor: color("border", 0.65) },
            ]}
          >
            <GlobeIcon size={14} color={color("textSecondary")} />
            <Text variant="caption" weight="600" tone="textSecondary">
              {`${market.label} · ${market.currencyCode}`}
            </Text>
          </PressableScale>
        </View>

        <View style={styles.heroBlock}>
          <Title variant="title1">
            {entitlement.isPaid ? "You're on Ripe Pro" : offering.headline}
          </Title>
          <Text variant="body" tone="textSecondary">
            {entitlement.isPaid
              ? `Daily AI allowance: ${entitlement.quota.remaining}/${entitlement.quota.limit} remaining today.`
              : offering.subheadline}
          </Text>
        </View>

        {contextMessage && !entitlement.isPaid ? (
          <Surface
            style={[
              styles.contextCard,
              { backgroundColor: color("accentSoft"), borderColor: color("accent", 0.35) },
            ]}
          >
            <Text variant="subhead" weight="600" style={{ color: color("accent") }}>
              {contextMessage}
            </Text>
          </Surface>
        ) : null}

        {entitlement.isPaid ? (
          <Surface style={styles.activeCard}>
            <Text variant="headline">Active membership</Text>
            <Text variant="subhead" tone="textSecondary">
              {`Plan: ${entitlement.plan ?? "Ripe Pro"} · Status: ${entitlement.status}`}
            </Text>
            {entitlement.expiresAt ? (
              <Text variant="caption" tone="textSecondary">
                {`Renews / expires: ${new Date(entitlement.expiresAt).toLocaleDateString()}`}
              </Text>
            ) : null}
            <Button
              variant="secondary"
              disabled={restoring}
              onPress={() => {
                void handleRestore();
              }}
            >
              {restoring ? "Syncing…" : "Refresh subscription status"}
            </Button>
          </Surface>
        ) : (
          <>
            <View style={styles.plansStack}>
              {plans.map((plan) => {
                const selected = plan.skuId === selectedPlan.skuId;
                const displayPrice = plan.storePriceFormatted ?? plan.priceFormatted;
                return (
                  <PressableScale
                    key={plan.skuId}
                    onPress={() => {
                      haptic.selection();
                      setSelectedSku(plan.skuId);
                      trackEvent("paywall_plan_selected", {
                        sku_id: plan.skuId,
                        kind: plan.kind,
                        period: plan.period,
                        price_amount: plan.priceAmount,
                        currency: market.currencyCode,
                      });
                    }}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    style={[
                      styles.planCard,
                      continuousCurve,
                      {
                        backgroundColor: selected ? color("accentSoft") : color("surface"),
                        borderColor: selected ? color("accent") : color("border", 0.65),
                        borderWidth: selected ? 2 : StyleSheet.hairlineWidth,
                      },
                    ]}
                  >
                    <View style={styles.planTopRow}>
                      <View style={styles.planTitleWrap}>
                        <View style={styles.planTitleRow}>
                          {plan.kind === "squad" ? (
                            <UsersIcon size={16} color={selected ? color("accent") : color("text")} />
                          ) : null}
                          <Text variant="headline" numberOfLines={1} style={styles.flexShrink}>
                            {plan.title}
                          </Text>
                        </View>
                        {plan.badge ? (
                          <View
                            style={[
                              styles.badge,
                              continuousCurve,
                              {
                                backgroundColor: selected ? color("accent") : color("fill"),
                              },
                            ]}
                          >
                            <Text
                              variant="overline"
                              style={{
                                color: selected ? color("onAccent") : color("textSecondary"),
                              }}
                            >
                              {plan.badge}
                            </Text>
                          </View>
                        ) : null}
                      </View>

                      <View style={styles.planPriceCol}>
                        <Text variant="headline" numeric>
                          {plan.kind === "annual"
                            ? plan.monthlyEquivalentFormatted
                            : displayPrice}
                        </Text>
                        <Text variant="caption" tone="textSecondary" numeric>
                          {plan.kind === "annual"
                            ? `${displayPrice} / yr`
                            : plan.period === "3_months"
                              ? "for 3 months"
                              : "per month"}
                        </Text>
                      </View>
                    </View>

                    <Text variant="subhead" tone="textSecondary">
                      {plan.subtitle}
                    </Text>
                  </PressableScale>
                );
              })}
            </View>

            <Surface style={styles.timelineCard}>
              <Text variant="headline">
                {offering.isTier3
                  ? "Prepaid clarity, zero auto-debit"
                  : marketDetails.trialDays > 0
                    ? "How your free trial works"
                    : "Flexible membership"}
              </Text>
              <View style={styles.timelineList}>
                {offering.trialTimeline.map((step, idx) => {
                  const isLast = idx === offering.trialTimeline.length - 1;
                  return (
                    <View key={step.dayLabel} style={styles.timelineRow}>
                      <View style={styles.rail}>
                        <View
                          style={[
                            styles.dot,
                            {
                              backgroundColor: idx === 0 ? color("accent") : color("surface"),
                              borderColor: idx === 0 ? color("accent") : color("border"),
                            },
                          ]}
                        >
                          <CheckIcon
                            size={11}
                            strokeWidth={2.5}
                            color={idx === 0 ? color("onAccent") : color("textSecondary")}
                          />
                        </View>
                        {!isLast ? (
                          <View style={[styles.line, { backgroundColor: color("border") }]} />
                        ) : null}
                      </View>
                      <View style={styles.timelineText}>
                        <Text variant="caption" weight="700" style={{ color: color("accent") }}>
                          {step.dayLabel}
                        </Text>
                        <Text variant="subhead" weight="600">
                          {step.title}
                        </Text>
                        <Text variant="caption" tone="textSecondary">
                          {step.description}
                        </Text>
                      </View>
                    </View>
                  );
                })}
              </View>
            </Surface>

            <Surface style={styles.featuresCard}>
              <Text variant="headline">Everything in Ripe Pro</Text>
              <View style={styles.featureList}>
                {offering.proFeatures.map((item, idx) => {
                  const IconComp = FEATURE_ICONS[idx % FEATURE_ICONS.length];
                  return (
                    <View key={item.title} style={styles.featureRow}>
                      <View style={[styles.featureIcon, continuousCurve, { backgroundColor: color("accentSoft") }]}>
                        <IconComp size={16} color={color("accent")} />
                      </View>
                      <View style={styles.featureText}>
                        <Text variant="subhead" weight="600">
                          {item.title}
                        </Text>
                        <Text variant="caption" tone="textSecondary">
                          {item.detail}
                        </Text>
                      </View>
                    </View>
                  );
                })}
              </View>
            </Surface>

            <View style={styles.trustList}>
              {offering.trustNotes.map((note) => (
                <View key={note} style={styles.trustRow}>
                  <ShieldCheckIcon size={15} color={color("success")} />
                  <Text variant="caption" tone="textSecondary" style={styles.flex}>
                    {note}
                  </Text>
                </View>
              ))}
            </View>

            {error ? (
              <ErrorBanner
                message={error}
                onDismiss={() => {
                  setError(null);
                }}
              />
            ) : null}

            <View style={styles.ctaStack}>
              <Button
                size="lg"
                disabled={busy || restoring}
                onPress={() => {
                  void handlePurchase(false);
                }}
              >
                {busy ? "Processing…" : selectedPlan.ctaLabel}
              </Button>

              {webCheckoutEnabled ? (
                <Button
                  size="md"
                  variant="outline"
                  disabled={busy || restoring}
                  onPress={() => {
                    void handlePurchase(true);
                  }}
                >
                  {`Pay via web (${marketDetails.webPaymentMethods.join(" · ")})`}
                </Button>
              ) : null}

              <Button
                size="sm"
                variant="ghost"
                disabled={busy || restoring}
                onPress={() => {
                  void handleRestore();
                }}
              >
                {restoring ? "Restoring…" : "Restore purchases"}
              </Button>
            </View>

            <Text variant="caption" tone="textTertiary" style={styles.legalNote}>
              {selectedPlan.billingMode === "prepaid_non_renewing"
                ? "One-time prepaid pass. Does not auto-renew. Free manual tracking stays available anytime."
                : "Cancel anytime in 1 tap from your App Store or Google Play account settings."}
            </Text>
          </>
        )}
      </ScrollView>

      <RegionPickerSheet
        visible={regionSheetOpen}
        selectedMarketId={offering.marketId}
        hasOverride={hasOverride}
        onSelectCountry={handleSelectRegion}
        onClose={() => {
          setRegionSheetOpen(false);
        }}
      />
    </SafeArea>
  );
}

const DOT_SIZE = 24;

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    paddingHorizontal: 0,
  },
  scrollContent: {
    paddingHorizontal: gutter,
    paddingTop: space.sm,
    paddingBottom: space["3xl"],
    gap: space.lg,
  },
  topMetaRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space.sm,
    flexWrap: "wrap",
  },
  proPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
    paddingHorizontal: space.sm,
    paddingVertical: space.xs,
    borderRadius: radius.sm,
    borderWidth: StyleSheet.hairlineWidth,
  },
  regionChip: {
    minHeight: 36,
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
    borderRadius: radius.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
  heroBlock: {
    gap: space.xs,
  },
  contextCard: {
    padding: space.md,
  },
  activeCard: {
    gap: space.md,
  },
  plansStack: {
    gap: space.sm,
  },
  planCard: {
    borderRadius: radius.lg,
    padding: space.lg,
    gap: space.xs,
    minHeight: minTouch,
  },
  planTopRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: space.md,
  },
  planTitleWrap: {
    flex: 1,
    minWidth: 0,
    gap: space.xs,
  },
  planTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
  },
  badge: {
    alignSelf: "flex-start",
    paddingHorizontal: space.sm,
    paddingVertical: 3,
    borderRadius: radius.sm,
  },
  planPriceCol: {
    alignItems: "flex-end",
    flexShrink: 0,
  },
  timelineCard: {
    gap: space.md,
  },
  timelineList: {
    gap: 0,
  },
  timelineRow: {
    flexDirection: "row",
    gap: space.md,
  },
  rail: {
    width: DOT_SIZE,
    alignItems: "center",
  },
  dot: {
    width: DOT_SIZE,
    height: DOT_SIZE,
    borderRadius: DOT_SIZE / 2,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
  },
  line: {
    flex: 1,
    width: 2,
    minHeight: space.sm,
  },
  timelineText: {
    flex: 1,
    minWidth: 0,
    paddingBottom: space.md,
    gap: 2,
  },
  featuresCard: {
    gap: space.md,
  },
  featureList: {
    gap: space.md,
  },
  featureRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: space.md,
  },
  featureIcon: {
    width: 34,
    height: 34,
    borderRadius: radius.sm,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  featureText: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  trustList: {
    gap: space.xs,
  },
  trustRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
  },
  ctaStack: {
    gap: space.sm,
    marginTop: space.xs,
  },
  legalNote: {
    textAlign: "center",
  },
  flex: {
    flex: 1,
    minWidth: 0,
  },
  flexShrink: {
    flexShrink: 1,
  },
});
