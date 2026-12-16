# 03. Paywall, Retention & AI Cost Engineering

To keep net margins above **70%**, your engineering must do two things simultaneously: **drive high conversion** in Tier-1 markets and **prevent free users from burning AI API cash** in Tier-3 markets.

---

## 1. The "Sequenced Friction" Architecture (Spotify Model)

Never hit a user with a hard paywall before they feel the "magic" of the product, and never give away unlimited expensive AI forever.

### Tier-1 Markets (US, AU, CA, UK, SG, UAE, Nordics)
- **Onboarding (Minutes 1–3):** Quick 5-question personalization → 1-tap **Apple HealthKit / Google Health Connect** sync → Instant "Daily Readiness Score" preview → **Soft Paywall (14-Day Free Trial)**.
- **If User Skips Trial (Free Mode):**
  - **Allowed:** Passive step/sleep sync, manual workout logging, manual food search.
  - **Locked:** AI voice/photo food logging (capped at 3 lifetime free scans), 1-tap meal/exercise swaps, automated progressive overload, and deep HRV/recovery trends.

### India & Tier-3 Markets (Passive Mode)
- **Days 1–14 (Habit Trap):** Allow basic daily tracking + 1 AI photo/voice meal log per day so users build a 2-week data moat.
- **Day 15+ (Friction Triggers):** Lock AI food logging, 1-tap swaps, and 30+ day history behind the **₹99/3-month intro offer** or **₹1,299 Prepaid UPI Annual pass**.

---

## 2. Hybrid AI Cost Guardrails (Protecting Your Margins)

Running heavy Vision/LLM models on every user will destroy your unit economics. Architect your backend with a **90/10 Rule**:

### 90% Zero-Cost Deterministic Rules (Local / Lightweight Backend)
Handle all daily adaptive coaching with deterministic code—zero LLM tokens required:
- `IF sleep_hours < 6.0 AND hrv_drop > 15% THEN swap_workout(intensity="recovery_mobility")`
- `IF protein_intake < target * 0.7 FOR 3_days THEN trigger_card("protein_gap_alert")`
- `IF workout_completed == target_reps FOR 2_consecutive_sessions THEN increase_weight(5%)`

### 10% High-Value AI Calls (Strictly Rate-Limited)
Reserve LLM/Vision APIs (e.g., Gemini Flash / lightweight multimodal models) strictly for:
1. **3-Second Photo/Voice Food Logging:** Cache common meals per user (*"User's usual breakfast"*) so repeat meals cost **$0** in API calls.
2. **Monthly "Health Wrapped" Narrative:** Generated once every 30 days for paying subscribers only.

### Hard API Caps by Tier
| User Tier | AI Photo/Voice Logs | Daily Readiness Engine | Monthly Wrapped | Est. Monthly AI Cost / User |
| :--- | :--- | :--- | :--- | :--- |
| **Free (Tier-1)** | 3 lifetime scans | Basic Score only | Locked | **< $0.01** |
| **Free (India/Tier-3)** | 1/day (Days 1–14), then 0 | Basic Score only | Locked | **< $0.02** |
| **Paid Subscriber** | Up to 10/day (cached) | Full Adaptive Engine | Full AI + Share Cards | **$0.15 – $0.35** |

---

## 3. Anti-Churn Engineering (Beating the 90-Day Drop-Off)
- [ ] **Maintenance Mode Transition:** Automatically trigger a *"Protect Your Results"* phase the moment a user hits their target weight or strength goal.
- [ ] **Guilt-Free Rest Days:** Allow 1–2 "Recovery Days" per week that preserve the user's streak so a busy workday doesn't cause them to quit.
- [ ] **Early-Warning Drift Push:** If a paying user skips logging for 4 days, send a loss-aversion nudge (*"Your 3-week momentum is slipping—tap here for a 10-minute reset"*).
- [ ] **Billing Retry & Grace Period:** Enable Apple/Google Billing Grace Periods (16 days) and automated dunning emails for web subscribers to recover failed renewals.