/**
 * Global Pricing Matrix, SKU Architecture & Tier Quotas (shared across app and server).
 *
 * Mirrors the strategy in `docs/pricing/`:
 *  - `01_global_rollout_master_plan.md` (4-phase rollout)
 *  - `02_global_pricing_matrix_sku_architecture.md` (regional matrix + standardized SKUs)
 *  - `03_paywall_retention_ai_cost_engineering.md` (sequenced friction & 90/10 AI caps)
 */

export const PRO_ENTITLEMENT_ID = "pro" as const;

export const SKU_IDS = {
  proMonthly: "healthos_pro_monthly_v1",
  proAnnual: "healthos_pro_annual_v1",
  proAnnualTrial14d: "healthos_pro_annual_14dtrial_v1",
  squadMonthly: "healthos_squad_monthly_v1",
  proStudentMonthly: "healthos_pro_student_monthly_v1",
  indiaIntro3m: "healthos_india_intro_3m_v1",
  indiaPrepaidAnnual: "healthos_india_prepaid_annual_v1",
  uaeIntro1m: "healthos_uae_intro_1m_v1",
  ukEuIntro3m: "healthos_uk_eu_intro_3m_v1",
} as const;

export type SkuId = (typeof SKU_IDS)[keyof typeof SKU_IDS];

export const ALL_SKU_IDS: readonly SkuId[] = Object.values(SKU_IDS);

export type RolloutPhase = 1 | 2 | 3 | 4;
export type PricingMarketId =
  | "US"
  | "AU"
  | "NZ"
  | "CA"
  | "GB"
  | "EU"
  | "CH"
  | "NORDICS"
  | "SG"
  | "AE"
  | "JP"
  | "KR"
  | "IN";

export type BillingPeriod = "monthly" | "annual" | "3_months" | "1_month";
export type BillingMode = "auto_renewing" | "prepaid_non_renewing";
export type PlanKind = "annual" | "monthly" | "intro" | "squad";

/** Server & client quota constants (`03_paywall_retention_ai_cost_engineering.md`). */
export const TIER_QUOTAS = {
  paidDailyAiLimit: 10,
  tier1LifetimeFreeLimit: 3,
  tier3DailyFreeLimit: 1,
  tier3HabitWindowDays: 14,
} as const;

/** Countries on the India/Tier-3 Passive Mode sequenced-friction playbook. */
export const TIER3_COUNTRIES: readonly string[] = [
  "IN",
  "PK",
  "BD",
  "LK",
  "NP",
  "ID",
  "PH",
  "NG",
  "KE",
  "EG",
];

const TIER3_COUNTRY_SET = new Set(TIER3_COUNTRIES);

export type PricingPlan = {
  skuId: SkuId;
  kind: PlanKind;
  title: string;
  subtitle: string;
  priceAmount: number;
  priceFormatted: string;
  monthlyEquivalentFormatted: string;
  period: BillingPeriod;
  billingMode: BillingMode;
  trialDays: number;
  savingsPercent?: number;
  badge?: string;
  isDefaultSelected: boolean;
  ctaLabel: string;
  seats: number;
  durationDays: number;
};

export type TrialTimelineStep = {
  dayLabel: string;
  title: string;
  description: string;
};

export type PricingMarket = {
  id: PricingMarketId;
  label: string;
  rolloutPhase: RolloutPhase;
  countryCodes: readonly string[];
  currencyCode: string;
  currencySymbol: string;
  zeroDecimalCurrency?: boolean;
  isTier3: boolean;
  preferredWebProvider: "stripe" | "razorpay";
  trialDays: number;
  monthlyPrice: number;
  annualPrice: number;
  squadMonthlyPrice: number;
  squadSeats: number;
  studentMonthlyPrice: number;
  introOffer?: {
    skuId: SkuId;
    title: string;
    subtitle: string;
    price: number;
    period: "1_month" | "3_months";
    durationDays: number;
    billingMode: BillingMode;
  };
  annualPrepaidOnly?: boolean;
  trustNotes: readonly string[];
  /** Highlighted web payment options from the regional playbooks. */
  webPaymentMethods: readonly string[];
};

export type PaywallOffering = {
  marketId: PricingMarketId;
  countryCode: string;
  marketLabel: string;
  currencyCode: string;
  currencySymbol: string;
  rolloutPhase: RolloutPhase;
  isTier3: boolean;
  preferredWebProvider: "stripe" | "razorpay";
  headline: string;
  subheadline: string;
  plans: PricingPlan[];
  trialTimeline: TrialTimelineStep[];
  trustNotes: readonly string[];
  proFeatures: readonly {
    title: string;
    detail: string;
  }[];
};

const MARKETS: Record<PricingMarketId, PricingMarket> = {
  AU: {
    id: "AU",
    label: "Australia",
    rolloutPhase: 1,
    countryCodes: ["AU"],
    currencyCode: "AUD",
    currencySymbol: "A$",
    isTier3: false,
    preferredWebProvider: "stripe",
    trialDays: 14,
    monthlyPrice: 19.99,
    annualPrice: 139.99,
    squadMonthlyPrice: 32.99,
    squadSeats: 4,
    studentMonthlyPrice: 9.99,
    trustNotes: [
      "14-day free trial · cancel anytime in 1 tap",
      "Clean, ad-free experience",
    ],
    webPaymentMethods: ["Apple Pay", "Google Pay", "Card"],
  },
  NZ: {
    id: "NZ",
    label: "New Zealand",
    rolloutPhase: 1,
    countryCodes: ["NZ"],
    currencyCode: "NZD",
    currencySymbol: "NZ$",
    isTier3: false,
    preferredWebProvider: "stripe",
    trialDays: 14,
    monthlyPrice: 21.99,
    annualPrice: 149.99,
    squadMonthlyPrice: 34.99,
    squadSeats: 4,
    studentMonthlyPrice: 10.99,
    trustNotes: [
      "14-day free trial · cancel anytime in 1 tap",
      "Clean, ad-free experience",
    ],
    webPaymentMethods: ["Apple Pay", "Google Pay", "Card"],
  },
  CA: {
    id: "CA",
    label: "Canada",
    rolloutPhase: 1,
    countryCodes: ["CA"],
    currencyCode: "CAD",
    currencySymbol: "C$",
    isTier3: false,
    preferredWebProvider: "stripe",
    trialDays: 14,
    monthlyPrice: 17.99,
    annualPrice: 129.99,
    squadMonthlyPrice: 29.99,
    squadSeats: 4,
    studentMonthlyPrice: 8.99,
    trustNotes: [
      "14-day free trial · cancel anytime in 1 tap",
      "Downloadable receipts for Wellness Spending Accounts",
    ],
    webPaymentMethods: ["Apple Pay", "Google Pay", "Card"],
  },
  GB: {
    id: "GB",
    label: "United Kingdom",
    rolloutPhase: 1,
    countryCodes: ["GB", "UK", "GG", "JE", "IM"],
    currencyCode: "GBP",
    currencySymbol: "£",
    isTier3: false,
    preferredWebProvider: "stripe",
    trialDays: 14,
    monthlyPrice: 11.99,
    annualPrice: 89.99,
    squadMonthlyPrice: 18.99,
    squadSeats: 3,
    studentMonthlyPrice: 5.99,
    introOffer: {
      skuId: SKU_IDS.ukEuIntro3m,
      title: "90-Day Habit Pass",
      subtitle: "3 months full access, then standard billing",
      price: 9.99,
      period: "3_months",
      durationDays: 90,
      billingMode: "auto_renewing",
    },
    trustNotes: [
      "Zero data selling · GDPR-native · ad-free",
      "14-day free trial · cancel anytime in 1 tap",
    ],
    webPaymentMethods: ["Apple Pay", "Google Pay", "Card"],
  },
  SG: {
    id: "SG",
    label: "Singapore",
    rolloutPhase: 1,
    countryCodes: ["SG"],
    currencyCode: "SGD",
    currencySymbol: "S$",
    isTier3: false,
    preferredWebProvider: "stripe",
    trialDays: 14,
    monthlyPrice: 16.99,
    annualPrice: 119.99,
    squadMonthlyPrice: 28.99,
    squadSeats: 4,
    studentMonthlyPrice: 7.99,
    trustNotes: [
      "14-day free trial · cancel anytime in 1 tap",
      "Built for 3-second hawker & restaurant meal logging",
    ],
    webPaymentMethods: ["Apple Pay", "PayNow", "Card"],
  },
  US: {
    id: "US",
    label: "United States",
    rolloutPhase: 2,
    countryCodes: ["US", "PR", "GU", "VI"],
    currencyCode: "USD",
    currencySymbol: "$",
    isTier3: false,
    preferredWebProvider: "stripe",
    trialDays: 14,
    monthlyPrice: 14.99,
    annualPrice: 119.99,
    squadMonthlyPrice: 24.99,
    squadSeats: 4,
    studentMonthlyPrice: 6.99,
    trustNotes: [
      "HSA / FSA pre-tax eligible on web checkout",
      "14-day free trial · cancel anytime in 1 tap",
    ],
    webPaymentMethods: ["Apple Pay", "HSA / FSA", "Card"],
  },
  AE: {
    id: "AE",
    label: "UAE & GCC",
    rolloutPhase: 2,
    countryCodes: ["AE", "SA", "QA", "KW", "BH", "OM"],
    currencyCode: "AED",
    currencySymbol: "AED ",
    zeroDecimalCurrency: true,
    isTier3: false,
    preferredWebProvider: "stripe",
    trialDays: 0,
    monthlyPrice: 49,
    annualPrice: 399,
    squadMonthlyPrice: 89,
    squadSeats: 4,
    studentMonthlyPrice: 25,
    introOffer: {
      skuId: SKU_IDS.uaeIntro1m,
      title: "1st Month Intro",
      subtitle: "Try Ripe Pro for your first month",
      price: 19,
      period: "1_month",
      durationDays: 30,
      billingMode: "auto_renewing",
    },
    trustNotes: [
      "4 interest-free installments available via Tabby",
      "Dining-out & delivery meal macro intelligence",
    ],
    webPaymentMethods: ["Apple Pay", "Tabby 4x", "Card"],
  },
  CH: {
    id: "CH",
    label: "Switzerland",
    rolloutPhase: 2,
    countryCodes: ["CH", "LI"],
    currencyCode: "CHF",
    currencySymbol: "CHF ",
    isTier3: false,
    preferredWebProvider: "stripe",
    trialDays: 14,
    monthlyPrice: 13.99,
    annualPrice: 109.99,
    squadMonthlyPrice: 22.99,
    squadSeats: 3,
    studentMonthlyPrice: 6.99,
    trustNotes: [
      "Ad-free · Zero data selling · Swiss & GDPR privacy",
      "14-day free trial · cancel anytime in 1 tap",
    ],
    webPaymentMethods: ["Apple Pay", "TWINT", "Card"],
  },
  NORDICS: {
    id: "NORDICS",
    label: "Nordics",
    rolloutPhase: 2,
    countryCodes: ["NO", "SE", "DK", "IS"],
    currencyCode: "EUR",
    currencySymbol: "€",
    isTier3: false,
    preferredWebProvider: "stripe",
    trialDays: 14,
    monthlyPrice: 12.99,
    annualPrice: 99.99,
    squadMonthlyPrice: 21.99,
    squadSeats: 3,
    studentMonthlyPrice: 6.49,
    trustNotes: [
      "Ad-free · Zero data selling · GDPR-compliant",
      "Employer wellness allowance receipts supported",
    ],
    webPaymentMethods: ["Apple Pay", "Klarna", "Card"],
  },
  EU: {
    id: "EU",
    label: "Western Europe",
    rolloutPhase: 3,
    countryCodes: ["DE", "FR", "NL", "IE", "ES", "IT", "AT", "BE", "PT", "LU", "FI"],
    currencyCode: "EUR",
    currencySymbol: "€",
    isTier3: false,
    preferredWebProvider: "stripe",
    trialDays: 14,
    monthlyPrice: 12.99,
    annualPrice: 99.99,
    squadMonthlyPrice: 19.99,
    squadSeats: 3,
    studentMonthlyPrice: 6.49,
    introOffer: {
      skuId: SKU_IDS.ukEuIntro3m,
      title: "90-Day Habit Pass",
      subtitle: "3 months full access, then standard billing",
      price: 9.99,
      period: "3_months",
      durationDays: 90,
      billingMode: "auto_renewing",
    },
    trustNotes: [
      "Zero data selling · GDPR-native · ad-free",
      "14-day free trial · cancel anytime in 1 tap",
    ],
    webPaymentMethods: ["Apple Pay", "SEPA / iDEAL", "Card"],
  },
  JP: {
    id: "JP",
    label: "Japan",
    rolloutPhase: 3,
    countryCodes: ["JP"],
    currencyCode: "JPY",
    currencySymbol: "¥",
    zeroDecimalCurrency: true,
    isTier3: false,
    preferredWebProvider: "stripe",
    trialDays: 14,
    monthlyPrice: 1600,
    annualPrice: 12800,
    squadMonthlyPrice: 2800,
    squadSeats: 3,
    studentMonthlyPrice: 800,
    trustNotes: [
      "14-day free trial · cancel anytime",
      "Precision local meal & convenience store nutrition",
    ],
    webPaymentMethods: ["Apple Pay", "Card"],
  },
  KR: {
    id: "KR",
    label: "South Korea",
    rolloutPhase: 3,
    countryCodes: ["KR"],
    currencyCode: "KRW",
    currencySymbol: "₩",
    zeroDecimalCurrency: true,
    isTier3: false,
    preferredWebProvider: "stripe",
    trialDays: 14,
    monthlyPrice: 14900,
    annualPrice: 119000,
    squadMonthlyPrice: 26000,
    squadSeats: 3,
    studentMonthlyPrice: 7500,
    trustNotes: [
      "14-day free trial · cancel anytime",
      "Works with Health Connect & Samsung Health",
    ],
    webPaymentMethods: ["Card", "Google Pay"],
  },
  IN: {
    id: "IN",
    label: "India",
    rolloutPhase: 4,
    countryCodes: [...TIER3_COUNTRIES],
    currencyCode: "INR",
    currencySymbol: "₹",
    zeroDecimalCurrency: true,
    isTier3: true,
    preferredWebProvider: "razorpay",
    trialDays: 0,
    monthlyPrice: 139,
    annualPrice: 1299,
    squadMonthlyPrice: 249,
    squadSeats: 3,
    studentMonthlyPrice: 59,
    introOffer: {
      skuId: SKU_IDS.indiaIntro3m,
      title: "90-Day Habit Pack",
      subtitle: "One-time UPI payment · no auto-debit",
      price: 99,
      period: "3_months",
      durationDays: 90,
      billingMode: "prepaid_non_renewing",
    },
    annualPrepaidOnly: true,
    trustNotes: [
      "100% UPI prepaid · zero auto-debit traps",
      "Manual food & workout logging stays free forever",
    ],
    webPaymentMethods: ["UPI", "Card", "NetBanking"],
  },
};

const COUNTRY_TO_MARKET = new Map<string, PricingMarketId>();
for (const market of Object.values(MARKETS)) {
  for (const code of market.countryCodes) {
    COUNTRY_TO_MARKET.set(code.toUpperCase(), market.id);
  }
}

export const ALL_PRICING_MARKETS: readonly PricingMarket[] = Object.values(MARKETS);

export function isTier3Country(countryCode?: string | null): boolean {
  if (!countryCode) return false;
  return TIER3_COUNTRY_SET.has(countryCode.trim().toUpperCase());
}

/**
 * Resolves a country code (ISO 3166-1 alpha-2) to its pricing market.
 * Unknown regions default to US (USD) global Tier-1 pricing unless Tier-3.
 */
export function resolvePricingMarket(countryCode?: string | null): PricingMarket {
  const normalized = countryCode?.trim().toUpperCase();
  if (normalized) {
    const id = COUNTRY_TO_MARKET.get(normalized);
    if (id) return MARKETS[id];
  }
  return MARKETS.US;
}

export function formatMoney(
  amount: number,
  market: Pick<PricingMarket, "currencySymbol" | "zeroDecimalCurrency" | "id">,
): string {
  if (market.zeroDecimalCurrency) {
    const rounded = Math.round(amount);
    const formatted =
      market.id === "IN"
        ? rounded.toLocaleString("en-IN")
        : rounded.toLocaleString("en-US");
    return `${market.currencySymbol}${formatted}`;
  }
  return `${market.currencySymbol}${amount.toFixed(2)}`;
}

/** Computes annual savings percentage relative to 12× standard monthly anchor. */
export function computePlanSavingsPercent(monthlyPrice: number, annualPrice: number): number {
  const yearlyAtMonthly = monthlyPrice * 12;
  if (yearlyAtMonthly <= 0 || annualPrice >= yearlyAtMonthly) return 0;
  return Math.round(((yearlyAtMonthly - annualPrice) / yearlyAtMonthly) * 100);
}

/** Resolves the expected duration in days for a SKU (used for prepaid/non-renewing expiry). */
export function getSkuDurationDays(skuId: string): number {
  if (skuId === SKU_IDS.indiaIntro3m || skuId === SKU_IDS.ukEuIntro3m) return 90;
  if (
    skuId === SKU_IDS.proAnnual ||
    skuId === SKU_IDS.proAnnualTrial14d ||
    skuId === SKU_IDS.indiaPrepaidAnnual
  ) {
    return 365;
  }
  return 30;
}

export function getPaywallOffering(countryCode?: string | null): PaywallOffering {
  const market = resolvePricingMarket(countryCode);
  const resolvedCountry = countryCode?.trim().toUpperCase() || market.countryCodes[0];
  const savings = computePlanSavingsPercent(market.monthlyPrice, market.annualPrice);
  const monthlyEquivalent = market.zeroDecimalCurrency
    ? Math.round(market.annualPrice / 12)
    : Number((market.annualPrice / 12).toFixed(2));
  const annualPriceText = formatMoney(market.annualPrice, market);
  const monthlyEqText = formatMoney(monthlyEquivalent, market);
  const monthlyPriceText = formatMoney(market.monthlyPrice, market);
  const squadPriceText = formatMoney(market.squadMonthlyPrice, market);

  const annualSku = market.annualPrepaidOnly
    ? SKU_IDS.indiaPrepaidAnnual
    : market.trialDays > 0
      ? SKU_IDS.proAnnualTrial14d
      : SKU_IDS.proAnnual;

  const annualPlan: PricingPlan = {
    skuId: annualSku,
    kind: "annual",
    title: market.annualPrepaidOnly ? "Annual UPI Prepaid" : "Annual",
    subtitle: market.annualPrepaidOnly
      ? `One-time ${annualPriceText} for 12 months · no auto-renewal`
      : `Billed annually at ${annualPriceText}`,
    priceAmount: market.annualPrice,
    priceFormatted: annualPriceText,
    monthlyEquivalentFormatted: `${monthlyEqText} / mo`,
    period: "annual",
    billingMode: market.annualPrepaidOnly ? "prepaid_non_renewing" : "auto_renewing",
    trialDays: market.trialDays,
    savingsPercent: savings,
    badge: savings > 0 ? `BEST VALUE · SAVE ${savings}%` : "BEST VALUE",
    isDefaultSelected: true,
    ctaLabel:
      market.trialDays > 0
        ? `Start ${market.trialDays}-day free trial`
        : market.annualPrepaidOnly
          ? `Unlock 1 year · ${annualPriceText}`
          : `Continue · ${annualPriceText}/yr`,
    seats: 1,
    durationDays: 365,
  };

  const monthlyPlan: PricingPlan = {
    skuId: SKU_IDS.proMonthly,
    kind: "monthly",
    title: "Monthly",
    subtitle: market.isTier3
      ? "Flexible month-to-month access"
      : "Flexible monthly billing · cancel anytime",
    priceAmount: market.monthlyPrice,
    priceFormatted: monthlyPriceText,
    monthlyEquivalentFormatted: `${monthlyPriceText} / mo`,
    period: "monthly",
    billingMode: "auto_renewing",
    trialDays: 0,
    isDefaultSelected: false,
    ctaLabel: `Continue · ${monthlyPriceText}/mo`,
    seats: 1,
    durationDays: 30,
  };

  const plans: PricingPlan[] = [annualPlan];

  if (market.introOffer) {
    const intro = market.introOffer;
    const introFormatted = formatMoney(intro.price, market);
    const introPerMonth = market.zeroDecimalCurrency
      ? Math.round(intro.price / (intro.period === "3_months" ? 3 : 1))
      : Number((intro.price / (intro.period === "3_months" ? 3 : 1)).toFixed(2));
    plans.push({
      skuId: intro.skuId,
      kind: "intro",
      title: intro.title,
      subtitle: intro.subtitle,
      priceAmount: intro.price,
      priceFormatted: introFormatted,
      monthlyEquivalentFormatted: `${formatMoney(introPerMonth, market)} / mo`,
      period: intro.period,
      billingMode: intro.billingMode,
      trialDays: 0,
      badge: "HABIT STARTER",
      isDefaultSelected: false,
      ctaLabel:
        intro.period === "3_months"
          ? `Get 3 months for ${introFormatted}`
          : `Start 1st month · ${introFormatted}`,
      seats: 1,
      durationDays: intro.durationDays,
    });
  }

  plans.push(monthlyPlan);

  const squadPerSeat = market.zeroDecimalCurrency
    ? Math.round(market.squadMonthlyPrice / market.squadSeats)
    : Number((market.squadMonthlyPrice / market.squadSeats).toFixed(2));
  plans.push({
    skuId: SKU_IDS.squadMonthly,
    kind: "squad",
    title: `Squad Pass (${market.squadSeats} accounts)`,
    subtitle: `~${formatMoney(squadPerSeat, market)}/person · share with partner or gym crew`,
    priceAmount: market.squadMonthlyPrice,
    priceFormatted: squadPriceText,
    monthlyEquivalentFormatted: `${squadPriceText} / mo`,
    period: "monthly",
    billingMode: "auto_renewing",
    trialDays: 0,
    badge: `UP TO ${market.squadSeats} USERS`,
    isDefaultSelected: false,
    ctaLabel: `Start Squad Pass · ${squadPriceText}/mo`,
    seats: market.squadSeats,
    durationDays: 30,
  });

  const trialTimeline: TrialTimelineStep[] =
    market.trialDays > 0
      ? [
          {
            dayLabel: "Today",
            title: "Full Ripe Pro access",
            description:
              "Unlock 3-second AI meal photo logging, recipe imports, Sunday batch prep, and adaptive coaching.",
          },
          {
            dayLabel: `Day ${Math.max(1, market.trialDays - 2)}`,
            title: "Trial reminder",
            description: "We'll send you a heads-up before your free trial ends.",
          },
          {
            dayLabel: `Day ${market.trialDays}`,
            title: "Subscription begins",
            description: `You're billed ${annualPriceText}/yr unless you cancel in 1 tap beforehand.`,
          },
        ]
      : market.annualPrepaidOnly
        ? [
            {
              dayLabel: "Today",
              title: "Instant Pro unlock via UPI",
              description: "Unlock up to 10 AI meal/coach logs a day, craving recipes, and batch prep.",
            },
            {
              dayLabel: "No surprises",
              title: "Zero auto-debit",
              description: "Prepaid plans never auto-charge your bank or UPI mandate.",
            },
            {
              dayLabel: "Always yours",
              title: "Your data stays free",
              description: "Manual meal & workout logging and your logged history stay free forever.",
            },
          ]
        : [
            {
              dayLabel: "Today",
              title: "Full Ripe Pro access",
              description: "Unlock AI meal photo logging, recipe imports, Sunday batch prep, and adaptive coaching.",
            },
            {
              dayLabel: "Anytime",
              title: "Cancel in 1 tap",
              description: "Pause or cancel anytime directly in your store settings.",
            },
          ];

  return {
    marketId: market.id,
    countryCode: resolvedCountry,
    marketLabel: market.label,
    currencyCode: market.currencyCode,
    currencySymbol: market.currencySymbol,
    rolloutPhase: market.rolloutPhase,
    isTier3: market.isTier3,
    preferredWebProvider: market.preferredWebProvider,
    headline:
      market.trialDays > 0
        ? `Try Ripe Pro free for ${market.trialDays} days`
        : "Upgrade to Ripe Pro",
    subheadline: market.isTier3
      ? "Built for Indian kitchens & fast daily logging — prepaid with zero auto-debit."
      : "3-second AI meal logging, smart recipe swaps, Sunday batch prep, and cloud sync.",
    plans,
    trialTimeline,
    trustNotes: market.trustNotes,
    proFeatures: [
      {
        title: "3-second AI meal & voice logging",
        detail: `Up to ${TIER_QUOTAS.paidDailyAiLimit} AI scans & coach queries every day`,
      },
      {
        title: "Craving & Reels recipe builder",
        detail: "Turn cravings or YouTube/Instagram links into macro-matched recipes",
      },
      {
        title: "Sunday batch prep timelines",
        detail: "Parallel 60–90 minute cooking schedules built from your weekly meal plan",
      },
      {
        title: "AI check-in coaching & cloud sync",
        detail: "Weekly adaptive narration and automatic backup across devices",
      },
    ],
  };
}

/** Finds a plan in a market by SKU ID (falls back to resolving across standard SKUs). */
export function findMarketPlanBySku(
  countryCode: string | null | undefined,
  skuId: SkuId,
): PricingPlan | undefined {
  const offering = getPaywallOffering(countryCode);
  return offering.plans.find((p) => p.skuId === skuId);
}
