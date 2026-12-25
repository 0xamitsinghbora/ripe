# 02. MCP Funnel Implementation, Metrics & Directory SEO

> **Last Updated:** `2026-12-25` · **Branch:** `feat/mcp-plugin`

## 1. Funnel Improvements Implemented

| Area | Before | After | File(s) |
| --- | --- | --- | --- |
| **Onboarding length** | 6 back-and-forth chat turns | **3 compressed turns** + instant rough `quickEstimate` (daily kcal & protein) after Turn 2 to reward momentum | `server/src/mcp/onboardingStep.ts`, `server/src/mcp/onboardingTools.ts`, `server/src/mcp/server.ts` |
| **Budget quick replies** | India-heavy (`₹4k, ₹6k, ₹10k, $350`) for all markets | **Region-aware** (`AU → A$`, `GB → £`, `CA → C$`, `SG → S$`, `IN → ₹`, default/US → `$`) | `server/src/mcp/onboardingStep.ts` |
| **Plan preview vs. leak** | Full 7-day rotating meal plan printed free in chat | **Free/trial:** exact targets + **Days 1–3 sample menu** + full workout split (`previewOnly: true`, `lockedDaysCount: 4`). **Pro:** full 7-day rotating meal cycle (`previewOnly: false`) | `server/src/mcp/onboardingTools.ts` |
| **Default uncarded trial** | `21` days (`MCP_FREE_TRIAL_DAYS=21`) | **`7` days** (`MCP_FREE_TRIAL_DAYS=7`, still env-configurable for A/B testing `7` vs `14` vs `21`) | `server/src/env.ts`, `server/src/mcp/config.ts` |
| **CTA copy & attribution** | Generic blurb, no source tracking | Pain-triggered copy (`plan`, `log` with pending log count, `upgrade`, `home`) + `?src=chatgpt|gemini|claude|other` | `server/src/mcp/trial.ts`, `server/src/mcp/tools.ts`, `server/src/mcp/onboardingTools.ts` |
| **`/open` conversion bridge** | Static card with raw `ripe://` links | **OS-aware bridge** (iOS App Store primary + Apple Smart App Banner, Android Play Store primary, desktop copy-link + store badges), plan/benefit preview card, safe `/open/go` tracking redirect | `server/src/mcp/openPage.ts`, `server/src/routes/mcpRoutes.ts` |
| **Lifecycle email #1** | None | Optional pure template + fire-and-forget **Plan Ready email** sent via Resend after first `get_21_day_plan` (skipped safely if `RESEND_API_KEY` unset) | `server/src/mcp/lifecycleEmails.ts`, `server/src/mcp/onboardingTools.ts` |
| **Funnel telemetry** | `mcp_tool_called`, `mcp_checkout_created` only | Full funnel events added in `shared/analytics.ts` | `shared/analytics.ts`, `server/src/mcp/onboardingTools.ts`, `server/src/routes/mcpRoutes.ts` |

> **Desktop QR code follow-up:** Currently desktop `/open` provides one-tap copy-link + store buttons without adding an unapproved npm dependency. If desktop-to-phone QR scanning becomes a priority, approve a lightweight QR package (e.g., `qrcode`) to render inline SVG QR codes on `/open`.

---

## 2. PostHog Funnel Event Taxonomy

Every event is strictly non-PII (sanitized via `sanitizeEventProperties` in [`shared/analytics.ts`](../../shared/analytics.ts)):

| Step | Event | Key Properties |
| --- | --- | --- |
| 1. Connected | `mcp_connected` | `client_id`, `source_host` |
| 2. Started onboarding | `mcp_onboarding_started` | `source_host` |
| 3. Completed onboarding | `mcp_onboarding_completed` | `source_host`, `goal`, `diet`, `region` |
| 4. Generated plan | `mcp_plan_generated` | `source_host`, `duration_days`, `preview_only`, `trial_days` |
| 5. Opened `/open` bridge | `mcp_open_page_viewed` | `section`, `device` (`ios`/`android`/`desktop`), `source_host` |
| 6. Clicked store / deep link | `mcp_store_clicked` | `platform` (`ios`/`android`/`deep_link`), `section`, `source_host` |
| 7. Hit paywall / checkout | `mcp_checkout_created` | `provider`, `sku_id`, `source_host` |
| 8. Converted (webhook) | `subscription_activated` | `source`, `product_id`, `status` |

### Target Benchmarks to Measure Weekly
- **Onboarding completion (`started → completed`):** `≥ 65%` (target lift from compressing 6 → 3 turns).
- **`/open` CTR (`plan_generated → open_page_viewed`):** `≥ 20%`.
- **Store / deep-link click (`open_page_viewed → store_clicked`):** `≥ 45%` on mobile, `≥ 15%` on desktop.
- **Paywall → web checkout completion (`checkout_created → subscription_activated`):** `≥ 3–5%`.
- **Pro retention lift (MCP-connected vs. unconnected Pro):** `+5–10%` relative at D30/D90.

---

## 3. ChatGPT / Gemini Directory Listing Copy (SEO / AEO)

- **Name:** `Ripe — Personalized Meal Plan & Macro Tracker`
- **Short tagline:** `Build budget-friendly meal & workout plans, swap dishes, check barcodes, and log meals in 3 taps.`
- **Full description:**
  > Stop guessing random calories. Ripe calculates deterministic daily calorie and macro targets tailored to your goal, diet preference, allergies, and monthly food budget — then lets you swap meals, scan packaged barcodes, and log meals or workouts directly from chat. Open the Ripe mobile app anytime with the same email for 3-second plate photo logging, automatic grocery lists, barcode camera scanning, and offline tracking.
- **High-intent search keywords to cover naturally:**
  `high protein meal plan`, `macro calculator`, `fat loss diet on a budget`, `vegetarian protein plan`, `meal swap`, `workout split`, `barcode nutrition lookup`, `indian high protein diet`, `calorie tracker`.
- **Starter prompts:**
  1. `"Build me a high-protein meal and workout plan for my budget"`
  2. `"Log my lunch and tell me how much protein I have left today"`
  3. `"Swap tonight's dinner for something quicker with the same macros"`
  4. `"Check if 140g protein vegetarian fits my monthly grocery budget"`
