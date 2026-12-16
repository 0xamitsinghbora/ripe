# 02. Global Pricing Matrix & SKU Architecture

This document defines the exact subscription tiers, localized price points, and billing infrastructure required to run your global pricing strategy from a single codebase.

---

## 1. Master Regional Pricing Table

Configure these exact price points in **App Store Connect** and **Google Play Console** (do not rely on Apple/Google's default currency conversion, as it misprices purchasing power).

| Region / Tier | Currency | Intro / Habit Hook | Standard Monthly (Anchor) | Annual Plan (Hero Tier) | Squad / Family Pass (3–4 Users) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **United States** | USD ($) | 14-Day Free Trial | $14.99 / mo | **$119.99 / yr** ($9.99/mo) | $24.99 / mo |
| **Australia & NZ** | AUD (A$) | 14-Day Free Trial | A$19.99 / mo | **A$139.99 / yr** (A$11.66/mo) | A$32.99 / mo |
| **Canada** | CAD (C$) | 14-Day Free Trial | C$17.99 / mo | **C$129.99 / yr** (C$10.83/mo) | C$29.99 / mo |
| **United Kingdom** | GBP (£) | 14-Day Free Trial | £11.99 / mo | **£89.99 / yr** (£7.50/mo) | £18.99 / mo |
| **Switzerland & Nordics** | EUR / CHF | 14-Day Free Trial | €12.99 / CHF 13.99 | **€99.99 / CHF 109.99 / yr** | €21.99 / mo |
| **Singapore** | SGD (S$) | 14-Day Free Trial | S$16.99 / mo | **S$119.99 / yr** (S$10/mo) | S$28.99 / mo |
| **UAE & GCC** | AED | AED 19 (1st Mo) | AED 49 / mo | **AED 399 / yr** (or Tabby 4x) | AED 89 / mo |
| **India (Passive Mode)** | INR (₹) | ₹99 for 3 Months | ₹139 / mo | **₹1,299 / yr (UPI Prepaid)** | ₹249 / mo |

---

## 2. Billing & Infrastructure Stack (Build Once, Scale Globally)

Do not build custom receipt validation or regional pricing logic from scratch.

### A. Subscription Management Layer
- **Tool:** Integrate **RevenueCat** or **Adapty** on Day 1.
- **Why:** Handles App Store + Google Play receipt validation, A/B testing paywalls remotely without app updates, and localized pricing Offerings per country.

### B. Web-to-App Checkout (Save 15%–30% Store Fees)
- **Tool:** **Stripe** (Global) + **Razorpay** (India UPI Prepaid).
- **Strategy:** Once you scale Meta/TikTok ads in Phase 2 (US/UK/AU), route ad traffic to a **Web Onboarding Quiz → Stripe Checkout** before downloading the app.
  - Cuts Apple/Google's 15%–30% commission down to ~3% Stripe fees.
  - Enables **HSA/FSA payments** in the US and **Tabby/Tamara** BNPL in the UAE.

### C. SKU Naming Convention (Clean Analytics)
Keep your Product IDs standardized across iOS, Android, and Web:
- `healthos_pro_monthly_v1`
- `healthos_pro_annual_v1`
- `healthos_pro_annual_14dtrial_v1`
- `healthos_squad_monthly_v1`
- `healthos_india_prepaid_annual_v1` (Non-renewing consumable/prepaid SKU)

---

## 3. Paywall Psychology Rules
1. **Default Selection:** Always pre-select the **Annual Plan** on the paywall and badge it as *"BEST VALUE — SAVE 33%"*.
2. **Monthly Price Framing:** Display the Annual Plan as **"$9.99 / month (billed annually at $119.99)"** so the brain anchors on the low monthly equivalent.
3. **Trial Transparency (Boosts Conversion 20%+):** Use a visual 3-step timeline on the paywall:
   - *Day 1:* Full access to AI logging & wearable readiness.
   - *Day 12:* We'll send you a reminder before your trial ends.
   - *Day 14:* Subscription begins (cancel anytime in 1 tap).