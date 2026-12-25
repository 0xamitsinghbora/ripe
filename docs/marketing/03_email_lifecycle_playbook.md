# 03. Email Lifecycle Playbook (Plugin → App & Web Upgrade)

> **Last Updated:** `2026-12-25` · **Delivery:** Resend (`RESEND_API_KEY`) · **Templates:** `server/src/mcp/lifecycleEmails.ts`

Every OAuth user who connects ChatGPT or Gemini verifies an email address. Because assistant hosts do not expose push notifications, **email is Ripe's primary retention and conversion lever** for plugin users.

---

## Sequence Overview

| # | Trigger | Goal | Primary CTA | Status |
| --- | --- | --- | --- | --- |
| **1. Plan Ready** | Immediately after first `get_21_day_plan` | Drive same-day mobile app install while motivation peaks | Open `/open/plan?src=<host>` | **Implemented** (`sendMcpPlanReadyEmail`, fire-and-forget when `RESEND_API_KEY` is set) |
| **2. Photo Log Hook** | **Day 2** (if no mobile app sync yet) | Sell the speed advantage chat cannot match (plate photos + barcode camera) | Open `/open/log?src=email` | Template ready in `lifecycleEmails.ts` — wire to cron/worker when enabling campaigns |
| **3. Pending Logs Check-In** | **Day 5** (if user has pending inbox logs or active trial) | Loss-aversion nudge (*"keep your logs & streak synced"*) | Open `/open/plan?src=email` | Template ready in `lifecycleEmails.ts` |
| **4. Trial Ending** | **Day 6 & Day 7** (only if `!isProUser` across RevenueCat/Stripe/Razorpay) | Convert engaged free-trial users via web checkout | Secure web checkout link or `/open/upgrade?src=email` | Template ready in `lifecycleEmails.ts` |

---

## Email Copy Summary

### Email 1 — Plan Ready (`+0 min`)
- **Subject:** `Your Ripe plan is ready ({{calories}} kcal · {{protein}}g protein)`
- **Body:** Summary of daily targets, mention that Days 1–3 are ready in chat while the full rotation + grocery list + 3-second plate photo logging live in Ripe. Single primary CTA button: **Open my plan in Ripe**.

### Email 2 — 3-Second Photo Logging (`Day 2`)
- **Subject:** `Stop typing every meal — snap it in 3 seconds`
- **Body:** Remind them typing meals inside chat gets old fast. Highlight Ripe's plate photo logger, barcode camera, and offline sync using the same email.

### Email 3 — Pending Logs Check-In (`Day 5`)
- **Subject:** `Don't lose your week's momentum`
- **Body:** Mention their `{{pendingCount}}` log(s) / active targets are saved under their account and invite them to sync inside Ripe to see trends and grocery swaps.

### Email 4 — Trial Ending (`Day 6 / Day 7`, non-Pro only)
- **Subject:** `Your {{trialDays}}-day Ripe starter trial ends soon`
- **Body:** Clear breakdown of what stays unlocked with Ripe Pro (full 21-day rotating plans, 1-tap swaps, adaptive TDEE recalibration, unlimited chat + app logging, AI coach). Offer the secure Stripe/Razorpay web link (only when `!isProUser` — zero double-billing) or opening Ripe with the same email.

---

## Compliance & Hygiene Rules

1. **Unsubscribe header / preference:** Before enabling automated Day 2–7 campaigns in production, add one-click unsubscribe (`List-Unsubscribe`) and check marketing opt-out status in Postgres. (Email 1 is transactional/requested immediately after generating a plan.)
2. **Never log email addresses** in plain server logs; log only template key + success/failure status code.
3. **Never double-bill:** Always run `getUserEntitlement()` across RevenueCat, Stripe, Razorpay, and Promo before sending Email 4.
4. **No mobile app steering:** Keep web-checkout CTAs strictly inside web/assistant/email surfaces — never inside iOS/Android app UI.
