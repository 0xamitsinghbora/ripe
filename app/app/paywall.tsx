import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { Redirect, useLocalSearchParams, useRouter } from "expo-router";
import useSafetyGate from "@/lib/body/useSafetyGate";
import { CameraIcon, CircleCheckIcon, CircleIcon, PencilLineIcon, SparklesIcon, XIcon } from "lucide-react-native";

import Button from "@/components/ui/Button";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import { Toast } from "@/components/ui/Toast";
import { ScreenHeader, ScreenHeaderButton } from "@/components/ui/screen/ScreenHeader";
import { ScreenMain, ScreenMainScrollView, ScreenMainTitle } from "@/components/ui/screen/ScreenMain";
import { ScreenFooter, ScreenFooterButton } from "@/components/ui/screen/ScreenFooter";
import { openLegalPage } from "@/lib/legal";
import { track, type PaywallSource } from "@/lib/analytics";
import { useTranslation } from "@/lib/i18n";
import {
  isPurchasingAvailable,
  loadPaywallPlans,
  manageSubscription,
  purchasePlan,
  restorePurchases,
  useSubscription,
  type PaywallPlan,
} from "@/lib/subscription/subscription";
import useColors from "@/lib/ui/useColors";
import { radius, space } from "@/lib/ui/tokens";
import logError from "@/lib/utils/logError";

/**
 * Ripe Pro paywall. Opened at the end of onboarding, when the free photo
 * allowance runs out, and from Profile. Shows the 7-day trial only to people
 * Google Play says are eligible (see `PaywallPlan.trialDays`).
 */
export default function PaywallScreen() {
  const params = useLocalSearchParams<{ source?: PaywallSource }>();
  const source: PaywallSource = params.source ?? "profile";
  const router = useRouter();
  const { t } = useTranslation();
  const { color } = useColors();
  const status = useSubscription();

  const [plans, setPlans] = useState<PaywallPlan[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [busy, setBusy] = useState<"purchase" | "restore" | null>(null);

  const available = isPurchasingAvailable();

  const load = useCallback(async () => {
    setLoadFailed(false);
    setPlans(null);
    try {
      const loaded = await loadPaywallPlans();
      setPlans(loaded);
      setSelectedId(loaded.at(0)?.id ?? null);
      if (loaded.length === 0) setLoadFailed(true);
    } catch (error) {
      logError("loadPaywallPlans failed", error);
      setLoadFailed(true);
    }
  }, []);

  // Never upsell behind an eating-disorder or maternal safety gate (ISS-021/022).
  const { hidesUpsells } = useSafetyGate();

  useEffect(() => {
    if (hidesUpsells) return;
    track("paywall_viewed", { source });
    if (available) void load();
  }, [available, hidesUpsells, load, source]);

  if (hidesUpsells) return <Redirect href={"/app/(tabs)"} />;

  const close = () => {
    // Onboarding replaced itself with the paywall, so there's nothing to go back to.
    if (source === "onboarding" || !router.canGoBack()) {
      router.replace("/app/(tabs)");
    } else {
      router.back();
    }
  };

  const selected = plans?.find((plan) => plan.id === selectedId) ?? null;

  const handlePurchase = async () => {
    if (!selected || busy) return;
    setBusy("purchase");
    try {
      const result = await purchasePlan(selected, source);
      if (result === "purchased") {
        Toast.show({
          text: selected.trialDays ? t("paywall.trialStarted") : t("paywall.welcome"),
          variant: "success",
        });
        close();
      }
    } catch (error) {
      logError("purchase failed", error);
      Toast.show({ text: t("paywall.purchaseError"), variant: "error" });
    } finally {
      setBusy(null);
    }
  };

  const handleRestore = async () => {
    if (busy) return;
    setBusy("restore");
    try {
      const isPro = await restorePurchases();
      Toast.show({
        text: isPro ? t("paywall.restored") : t("paywall.nothingToRestore"),
        variant: isPro ? "success" : "error",
      });
      if (isPro) close();
    } catch (error) {
      logError("restore failed", error);
      Toast.show({ text: t("paywall.purchaseError"), variant: "error" });
    } finally {
      setBusy(null);
    }
  };

  const header = (
    <ScreenHeader>
      <ScreenHeaderButton accessibilityLabel={t("common.close")} Icon={XIcon} onPress={close} />
    </ScreenHeader>
  );

  // --- Already Pro ------------------------------------------------------------

  if (status?.isPro) {
    const date = status.expiresAt ? new Date(status.expiresAt).toLocaleDateString() : null;
    const line = !date
      ? null
      : status.periodType === "trial"
        ? t("paywall.activeTrial", { date })
        : status.willRenew
          ? t("paywall.activeRenews", { date })
          : t("paywall.activeEnds", { date });
    return (
      <ScreenMain edges={[]}>
        {header}
        <ScreenMainScrollView safeAreaProps={{ edges: ["left", "right"] }}>
          <ProBadge />
          <ScreenMainTitle title={t("paywall.activeTitle")} description={line ?? undefined} />
          <Benefits />
        </ScreenMainScrollView>
        <ScreenFooter>
          <ScreenFooterButton variant="secondary" onPress={() => void manageSubscription()}>
            {t("paywall.manage")}
          </ScreenFooterButton>
        </ScreenFooter>
      </ScreenMain>
    );
  }

  // --- Plans --------------------------------------------------------------------

  const monthly = plans?.find((plan) => plan.period === "monthly");
  const annual = plans?.find((plan) => plan.period === "annual");
  const annualSavings =
    monthly && annual && monthly.priceAmount > 0
      ? Math.round((1 - annual.priceAmount / (monthly.priceAmount * 12)) * 100)
      : 0;

  const priceLabel = (plan: PaywallPlan) =>
    plan.period === "annual"
      ? t("paywall.perYear", { price: plan.price })
      : plan.period === "monthly"
        ? t("paywall.perMonth", { price: plan.price })
        : plan.price;

  return (
    <ScreenMain edges={[]}>
      {header}
      <ScreenMainScrollView safeAreaProps={{ edges: ["left", "right"] }}>
        <ProBadge />
        <ScreenMainTitle title={t("paywall.title")} description={t("paywall.description")} />

        {source === "photo_limit" && (
          <Surface tone="fill" padding="md" style={styles.notice}>
            <Text variant="subhead">{t("paywall.limitReached")}</Text>
          </Surface>
        )}

        <Benefits />

        {!available ? (
          <Text variant="subhead" tone="textSecondary" style={styles.centered}>
            {t("paywall.unavailable")}
          </Text>
        ) : loadFailed ? (
          <View style={styles.centered}>
            <Text variant="subhead" tone="textSecondary" style={styles.centerText}>
              {t("paywall.loadError")}
            </Text>
            <Button variant="secondary" size="sm" onPress={() => void load()}>
              {t("paywall.retry")}
            </Button>
          </View>
        ) : !plans ? (
          <ActivityIndicator style={styles.centered} color={color("textSecondary")} />
        ) : (
          <View style={styles.plans}>
            {plans.map((plan) => {
              const isSelected = plan.id === selectedId;
              const Radio = isSelected ? CircleCheckIcon : CircleIcon;
              return (
                <Button
                  key={plan.id}
                  variant="base"
                  size="base"
                  accessibilityRole="radio"
                  accessibilityState={{ selected: isSelected }}
                  onPress={() => {
                    setSelectedId(plan.id);
                  }}
                >
                  <Surface
                    style={[
                      styles.plan,
                      {
                        borderColor: isSelected ? color("accent") : "transparent",
                        backgroundColor: isSelected ? color("accentSoft") : color("surface"),
                      },
                    ]}
                  >
                    <Radio size={22} color={isSelected ? color("accent") : color("textTertiary")} />
                    <View style={styles.planText}>
                      <Text variant="headline">
                        {plan.period === "annual"
                          ? t("paywall.annual")
                          : plan.period === "monthly"
                            ? t("paywall.monthly")
                            : plan.package.product.title}
                      </Text>
                      <Text variant="subhead" tone="textSecondary">
                        {plan.period === "annual" && plan.pricePerMonth
                          ? t("paywall.perMonthBilledYearly", { price: plan.pricePerMonth })
                          : priceLabel(plan)}
                      </Text>
                    </View>
                    <View style={styles.badges}>
                      {plan.period === "annual" && annualSavings > 0 && (
                        <Badge text={t("paywall.save", { percent: annualSavings })} strong />
                      )}
                      {plan.trialDays !== null && <Badge text={t("paywall.trialBadge", { days: plan.trialDays })} />}
                    </View>
                  </Surface>
                </Button>
              );
            })}
          </View>
        )}
      </ScreenMainScrollView>

      <ScreenFooter style={styles.footer}>
        {available && selected ? (
          <>
            <ScreenFooterButton
              disabled={busy !== null}
              onPress={() => void handlePurchase()}
            >
              {busy === "purchase"
                ? t("common.loading")
                : selected.trialDays
                  ? t("paywall.startTrial", { days: selected.trialDays })
                  : t("paywall.subscribe")}
            </ScreenFooterButton>
            <Text variant="caption" tone="textSecondary" style={styles.centerText}>
              {selected.trialDays
                ? t("paywall.trialTerms", { days: selected.trialDays, price: priceLabel(selected) })
                : t("paywall.terms", { price: priceLabel(selected) })}
            </Text>
            <View style={styles.links}>
              <Button variant="text" size="sm" disabled={busy !== null} onPress={() => void handleRestore()}>
                {busy === "restore" ? t("common.loading") : t("paywall.restore")}
              </Button>
              <Button variant="text" size="sm" onPress={() => { openLegalPage("privacy"); }}>
                {t("legal.privacy")}
              </Button>
              <Button variant="text" size="sm" onPress={() => { openLegalPage("terms"); }}>
                {t("legal.terms")}
              </Button>
            </View>
          </>
        ) : (
          <ScreenFooterButton variant="secondary" onPress={close}>
            {t("paywall.notNow")}
          </ScreenFooterButton>
        )}
      </ScreenFooter>
    </ScreenMain>
  );
}

/** The brand mark for Pro: a solid green tile, like an app icon. */
function ProBadge() {
  const { color } = useColors();
  return (
    <View style={[styles.proBadge, { backgroundColor: color("accent") }]}>
      <SparklesIcon size={30} color={color("onAccent")} strokeWidth={1.75} />
    </View>
  );
}

function Benefits() {
  const { t } = useTranslation();
  const { color } = useColors();
  const items = [
    { Icon: CameraIcon, text: t("paywall.benefit.photos") },
    { Icon: SparklesIcon, text: t("paywall.benefit.plans") },
    { Icon: PencilLineIcon, text: t("paywall.benefit.free") },
  ];
  return (
    <Surface style={styles.benefits}>
      {items.map(({ Icon, text }) => (
        <View key={text} style={styles.benefit}>
          <View style={[styles.benefitIcon, { backgroundColor: color("accentSoft") }]}>
            <Icon size={18} color={color("accent")} />
          </View>
          <Text variant="body" style={styles.benefitText}>
            {text}
          </Text>
        </View>
      ))}
    </Surface>
  );
}

function Badge({ text, strong = false }: { text: string; strong?: boolean }) {
  const { color } = useColors();
  return (
    <View style={[styles.badge, { backgroundColor: strong ? color("accent") : color("fill") }]}>
      <Text variant="caption" weight="600" color={strong ? color("onAccent") : color("text")}>
        {text}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  links: {
    flexDirection: "row",
    justifyContent: "center",
    flexWrap: "wrap",
  },
  notice: {
    marginBottom: space.lg,
  },
  proBadge: {
    width: 64,
    height: 64,
    borderRadius: radius.lg,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: space.lg,
  },
  benefits: {
    gap: space.lg,
    marginBottom: space.xl,
  },
  benefitIcon: {
    width: 36,
    height: 36,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
  },
  benefit: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
  },
  benefitText: {
    flex: 1,
  },
  plans: {
    gap: space.sm,
  },
  plan: {
    borderWidth: 1.5,
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
  },
  planText: {
    flex: 1,
    gap: 2,
  },
  badges: {
    alignItems: "flex-end",
    gap: space.xs,
  },
  badge: {
    borderRadius: radius.full,
    paddingHorizontal: space.sm,
    paddingVertical: 2,
  },
  centered: {
    alignItems: "center",
    gap: space.md,
    marginTop: space.lg,
  },
  centerText: {
    textAlign: "center",
  },
  footer: {
    gap: space.sm,
  },
});
