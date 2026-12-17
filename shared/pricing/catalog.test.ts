import assert from "node:assert/strict";
import { describe, test } from "node:test";
import {
  ALL_PRICING_MARKETS,
  ALL_SKU_IDS,
  SKU_IDS,
  TIER_QUOTAS,
  computePlanSavingsPercent,
  findMarketPlanBySku,
  getPaywallOffering,
  getSkuDurationDays,
  isTier3Country,
  resolvePricingMarket,
} from "./catalog";

describe("shared pricing catalog", () => {
  test("every regional market resolves expected currencies and prices from the pricing matrix", () => {
    const us = getPaywallOffering("US");
    assert.equal(us.currencyCode, "USD");
    assert.equal(us.plans[0]?.skuId, SKU_IDS.proAnnualTrial14d);
    assert.equal(us.plans[0]?.priceAmount, 119.99);
    assert.equal(us.plans[0]?.isDefaultSelected, true);
    assert.equal(us.plans[0]?.savingsPercent, 33);
    assert.equal(us.plans[0]?.trialDays, 14);
    assert.equal(us.plans.find((p) => p.kind === "monthly")?.priceAmount, 14.99);
    assert.equal(us.plans.find((p) => p.kind === "squad")?.priceAmount, 24.99);

    const au = getPaywallOffering("AU");
    assert.equal(au.currencyCode, "AUD");
    assert.equal(au.plans[0]?.priceFormatted, "A$139.99");
    assert.equal(au.plans.find((p) => p.kind === "monthly")?.priceFormatted, "A$19.99");

    const ca = getPaywallOffering("CA");
    assert.equal(ca.currencyCode, "CAD");
    assert.equal(ca.plans[0]?.priceFormatted, "C$129.99");

    const gb = getPaywallOffering("GB");
    assert.equal(gb.currencyCode, "GBP");
    assert.equal(gb.plans[0]?.priceFormatted, "£89.99");
    assert.ok(gb.plans.some((p) => p.skuId === SKU_IDS.ukEuIntro3m && p.priceFormatted === "£9.99"));

    const sg = getPaywallOffering("SG");
    assert.equal(sg.currencyCode, "SGD");
    assert.equal(sg.plans[0]?.priceFormatted, "S$119.99");

    const ae = getPaywallOffering("AE");
    assert.equal(ae.currencyCode, "AED");
    assert.equal(ae.plans[0]?.priceFormatted, "AED 399");
    assert.ok(ae.plans.some((p) => p.skuId === SKU_IDS.uaeIntro1m && p.priceFormatted === "AED 19"));

    const ch = getPaywallOffering("CH");
    assert.equal(ch.currencyCode, "CHF");
    assert.equal(ch.plans[0]?.priceFormatted, "CHF 109.99");

    const no = getPaywallOffering("NO");
    assert.equal(no.currencyCode, "EUR");
    assert.equal(no.plans[0]?.priceFormatted, "€99.99");

    const jp = getPaywallOffering("JP");
    assert.equal(jp.currencyCode, "JPY");
    assert.equal(jp.plans[0]?.priceFormatted, "¥12,800");

    const kr = getPaywallOffering("KR");
    assert.equal(kr.currencyCode, "KRW");
    assert.equal(kr.plans[0]?.priceFormatted, "₩119,000");
  });

  test("India uses prepaid UPI non-auto-renewing hero annual and 90-day ₹99 intro", () => {
    const india = getPaywallOffering("in");
    assert.equal(india.marketId, "IN");
    assert.equal(india.isTier3, true);
    assert.equal(india.preferredWebProvider, "razorpay");
    assert.equal(india.plans[0]?.skuId, SKU_IDS.indiaPrepaidAnnual);
    assert.equal(india.plans[0]?.billingMode, "prepaid_non_renewing");
    assert.equal(india.plans[0]?.priceFormatted, "₹1,299");
    assert.equal(india.plans[0]?.isDefaultSelected, true);

    const intro = india.plans.find((p) => p.skuId === SKU_IDS.indiaIntro3m);
    assert.ok(intro);
    assert.equal(intro.priceFormatted, "₹99");
    assert.equal(intro.billingMode, "prepaid_non_renewing");
    assert.equal(intro.durationDays, 90);
  });

  test("every market pre-selects exactly one annual hero plan and has valid trial/prepaid timeline", () => {
    for (const market of ALL_PRICING_MARKETS) {
      const offering = getPaywallOffering(market.countryCodes[0]);
      const defaults = offering.plans.filter((p) => p.isDefaultSelected);
      assert.equal(defaults.length, 1, `${market.id} should have exactly 1 default plan`);
      assert.equal(defaults[0]?.kind, "annual");
      assert.ok(offering.trialTimeline.length >= 2);
      assert.ok(offering.proFeatures.length >= 3);
    }
  });

  test("helpers compute savings, SKU durations, Tier-3 flags, and lookups", () => {
    assert.equal(computePlanSavingsPercent(14.99, 119.99), 33);
    assert.equal(computePlanSavingsPercent(10, 120), 0);
    assert.equal(getSkuDurationDays(SKU_IDS.indiaIntro3m), 90);
    assert.equal(getSkuDurationDays(SKU_IDS.indiaPrepaidAnnual), 365);
    assert.equal(getSkuDurationDays(SKU_IDS.proMonthly), 30);
    assert.equal(isTier3Country("IN"), true);
    assert.equal(isTier3Country("pk"), true);
    assert.equal(isTier3Country("US"), false);
    assert.equal(resolvePricingMarket("ZZ").id, "US");
    assert.ok(findMarketPlanBySku("AU", SKU_IDS.proAnnualTrial14d));
    assert.ok(ALL_SKU_IDS.length >= 7);
    assert.equal(TIER_QUOTAS.tier1LifetimeFreeLimit, 3);
  });
});
