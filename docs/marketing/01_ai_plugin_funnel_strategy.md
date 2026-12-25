# 01. AI Plugin (ChatGPT / Gemini) & Paid Funnel Strategy

> **Last Updated:** `2026-12-25`

## 1. Should Ripe Use ChatGPT & Gemini Plugins?

**Yes — keep and ship them.** Ripe's remote MCP server (`/mcp`) gives two strategic advantages at near-zero marginal cost:

1. **Free organic discovery (AI App Directory SEO/AEO):** High-intent users search inside ChatGPT and Gemini for meal plans, macro targets, vegetarian/high-protein diets, and workout splits.
2. **Retention moat + 0%-commission web checkout:** Existing Pro subscribers stay stickier when their assistant reads/logs against Ripe, and plugin-originated web upgrades via Stripe/Razorpay save Apple/Google's 15% Small Business fee (`~$15` saved per `$100` annual subscription).
3. **Zero LLM burn on core flows:** Deterministic tools (`mcp_onboarding`, `get_21_day_plan` preview, `lookup_barcode`, `swap_meal`, structured logging) cost `$0` in Ripe Gemini API tokens because the host assistant pays for reasoning tokens.

---

## 2. Why Paid Ads Should NOT Use `Ad → Plugin → App`

Sending cold paid traffic into a ChatGPT/Gemini plugin leaks conversion at every step:

| Leak | What Happens | Impact |
| --- | --- | --- |
| **Cold-traffic friction** | Ad click → open ChatGPT/Gemini → install/authorize Connected App → OAuth sign-in → consent → chat onboarding | Steep drop-off before users see value |
| **Attribution & pixel blind spot** | No Meta Pixel, TikTok Pixel, or Google Ads conversion signal inside ChatGPT/Gemini | Ad algorithms cannot optimize for payers; no retargeting |
| **Un-carded 21-day value leak** | Giving away the full 7-day rotation + swaps + logging for 21 days with no card and no push notifications | Users copy text and churn silently before Day 22 |
| **Weak install urgency** | Once the entire plan prints in chat, clicking an app link feels optional | Low Plugin → App Store install rate |
| **Broken desktop bridge** | Desktop ChatGPT/Gemini users (~40–60% of web traffic) hitting a raw `ripe://` link get nowhere | Lost high-LTV desktop conversions |

Compare with Ripe's pricing playbook ([`03_paywall_retention_ai_cost_engineering.md`](../pricing/03_paywall_retention_ai_cost_engineering.md)): Tier-1 markets should hit value + a soft paywall in **Minutes 1–3**, not Day 22.

---

## 3. Recommended 2-Track Funnel Architecture

Run **two separate funnels**, not one chained funnel:

| Track | Exact Flow | Goal | Paid Spend? |
| --- | --- | --- | --- |
| **Track 1: Paid Acquisition (Core Revenue)** | `Ad → Web Quiz (Stripe/Razorpay checkout) OR App Store → Visual Onboarding + Soft Paywall (14-day carded trial) → App → "Connect to ChatGPT/Gemini"` | Predictable Day-1/Day-30 ROAS, full CAPI/pixel tracking, `≥35%` Trial-to-Paid target ([`01_global_rollout_master_plan.md`](../pricing/01_global_rollout_master_plan.md)) | **Yes** (`AU, CA, UK, SG → US`; `$0` India) |
| **Track 2: Organic AI Wedge (Discovery + Retention)** | `ChatGPT/Gemini Directory → 3-Turn Region-Aware Onboarding → Instant Macro Preview → Days 1–3 Plan Preview → Email + Smart /open Bridge → App Install / Web Upgrade` | Free high-intent users, Pro retention lift, higher-margin web checkout | **No (`$0` spend)** |

---

## 4. Creative & Top-of-Funnel Angles

### A. Feature the Plugin in Ads — Click to Web Quiz / App Store
Use the ChatGPT/Gemini integration as the **hook and credibility differentiator** in UGC creative while routing clicks to your own tracked landing page or App Store listing:

- **Hook example 1 (Tier-1):** *"I connected my nutrition tracker to ChatGPT and asked for a 150g protein plan under A$500/month — then snapped my lunch in 3 seconds."*
- **Hook example 2 (Problem/Pain):** *"Stop letting ChatGPT guess random calories. Give it your real macros, pantry budget, and plate photos."*

### B. Viral Organic Wedge: Video Debunk Plugin
Your parked idea in [`docs/specs/future-ideas/video-debunk-plugin.md`](../specs/future-ideas/video-debunk-plugin.md) is the strongest organic top-of-funnel hook for AI directories:
- Users ask AI *"Is this fitness Reel/Short true?"* far more often than *"Connect my macro tracker."*
- Pair truth-check answers with **Save Recipe / Save Workout → Open in Ripe** to capture high-intent organic traffic at `$0` ad spend.

---

## 5. Non-Negotiable Compliance Guardrails

- **Web checkout (`Stripe` / `Razorpay`)** is only surfaced inside the external AI plugin and lifecycle emails.
- **Mobile app (`iOS` / `Android`)** uses **RevenueCat (Apple IAP / Google Play)** exclusively — zero web-checkout links, pricing comparisons, or steering copy inside the mobile app UI.
- **Double-billing guard:** `getUserEntitlement()` checks `revenuecat`, `stripe`, `razorpay`, and `promo` before ever creating a web checkout URL.
- **Geo discipline:** Always show region-appropriate currencies (`A$`, `£`, `C$`, `S$`, `$` vs. `₹`) matching the global rollout plan.
