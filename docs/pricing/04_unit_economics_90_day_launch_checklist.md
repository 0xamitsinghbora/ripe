# 04. Unit Economics & 90-Day Launch Checklist

This document provides the financial math required to reach **$10,000/month ($120,000/year) in gross revenue** and a step-by-step 90-day execution schedule.

---

## 1. The Math to $10,000 / Month (Profit vs. Volume)

The table below illustrates why launching in **Australia, UK, Canada, and the US** beats launching in India by a massive margin.

| Metric | Tier-1 Strategy (AU / UK / CA / US) | India-Only Strategy |
| :--- | :--- | :--- |
| **Hero Annual Price** | **$100 / year** (blended) | **$15 / year** (₹1,299) |
| **Paid Subscribers Needed for $120k/yr** | **1,200 subscribers** | **8,000 subscribers** |
| **Assumed Install-to-Paid Rate** | **4.0%** (iOS-first) | **1.4%** (Android-heavy) |
| **Total Installs Required** | **30,000 installs** | **571,428 installs** |
| **Store Commission (15% Small Business)** | -$18,000 / yr | -$18,000 / yr |
| **Est. Server & AI API Costs** | ~$3,600 / yr | ~$22,000+ / yr (19x user load) |
| **Gross Profit (Before Ad Spend)** | **~$98,400 / yr (~82% margin)** | **~$80,000 / yr (~66% margin)** |

### Key Unit Economics Formulas to Track Weekly
- **Customer Acquisition Cost (CAC) per Paid User:**
  $$\text{CAC} = \frac{\text{CPI}}{\text{Install-to-Paid Conversion Rate}}$$
  *(Example: If your Australia iOS CPI is $\$3.00$ and your conversion rate is $4\%$, your CAC is $\frac{\$3.00}{0.04} = \$75.00$. Against a $\$100$ Annual Plan netting $\$85$ after Apple's 15% fee, you are **profitable on Day 1**.)*
- **Target LTV:CAC Ratio:** Aim for $\ge 3:1$ over 18 months (factoring in Year 2 renewals).

---

## 2. 90-Day "From Scratch" Execution Checklist

### Days 1–30: Build & Instrument (MVP)
- [ ] Enroll in the **Apple App Store Small Business Program** and **Google Play 15% fee tier** (drops store commission from 30% to 15% on your first $1M/year).
- [ ] Build iOS MVP: Apple HealthKit sync + 3-second AI food logger + Deterministic Daily Readiness Engine.
- [ ] Integrate **RevenueCat** (or Adapty) with the Tier-1 SKUs (`$119.99/yr`, `A$139.99/yr`, `£89.99/yr`, `C$129.99/yr`).
- [ ] Integrate product analytics (**PostHog** or **Mixpanel**) to track: `install → healthkit_connected → first_food_log → paywall_viewed → trial_started → trial_converted`.

### Days 31–60: Soft Launch in the "Goldilocks Four" (AU, CA, UK, SG)
- [ ] Publish on iOS App Store in Australia, Canada, UK, and Singapore (plus India in Passive Mode for QA).
- [ ] Film 5–10 authentic English-language UGC videos (hook: *"Stop manually typing your meals—let your Apple Watch and 3-second photo logging run your day"*).
- [ ] Run $50/day on Meta Ads + Apple Search Ads in Australia and the UK.
- [ ] **Weekly Iteration:** Fix the biggest drop-off point in your onboarding funnel every Friday until Trial Start Rate hits $\ge 10\%$.

### Days 61–90: Optimize Paywall & Prepare US Scale
- [ ] Run your first RevenueCat A/B test: **14-Day Free Trial** vs. **7-Day Free Trial** vs. **Annual Price Point ($99 vs. $119)**.
- [ ] Verify Day-14 Trial-to-Paid conversion rate ($\ge 35\%$ target) and confirm net-positive Day-30 ROAS.
- [ ] Once profitable in AU/UK/CA, unlock **Phase 2**: turn on US, UAE, Switzerland, and Nordics ad campaigns and launch Web-to-App Stripe/HSA checkout.