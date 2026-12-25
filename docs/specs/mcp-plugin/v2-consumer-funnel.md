# MCP Plugin v2 — 1-Click Consumer Funnel (Onboarding → 21-Day Plan → Paywall → App Download)

> **Status:** `Implemented & Verified` (Live HTTPS verified `2026-12-25`)
> **Builds on:** [requirements.md](./requirements.md) · [hld.md](./hld.md) · [lld.md](./lld.md) · [ISSUE-0001](../../issues/issue-0001.md)
> **Created:** `2026-12-25`

---

## 1. Problem & Goal

v1 proved technical E2E connectivity across **Google Gemini** and **ChatGPT** (`10/10` tools, `5–10 ms` `/mcp`, real Valkey + Postgres), but the **user experience** is still developer-grade:
- Users had to manually configure Client IDs and copy redirect URIs.
- OAuth sign-in only offered Email OTP (no Google / Apple 1-tap sign-in).
- Prompts had to name internal tool arguments like `idempotencyKey`.
- Free users got a tiny `3 logs/week` teaser instead of experiencing a real **21-day diet + workout plan** powered deterministically by Ripe + explained by the user's own Gemini/ChatGPT AI (`$0` LLM cost to Ripe).
- Responses didn't guide users smoothly from **plan → Day-21 paywall → save & download the Ripe mobile app**.

**Goal:** Turn Ripe MCP into a zero-friction, natural-language consumer funnel:
1. **1-click install** (OAuth 2.1 Dynamic Client Registration — RFC 7591 `POST /oauth/register` + directory readiness).
2. **1-tap Google / Apple sign-in** (plus Email OTP fallback) directly on `/oauth/authorize`.
3. **Natural conversational onboarding** — user just says *"Help me get fit"* or *"Make me a 21-day diet and workout plan"*; zero internal keys or JSON syntax required.
4. **21-day deterministic diet + workout plan** (`$0` Ripe Gemini cost — host Gemini/ChatGPT does all explanation, motivation, and coaching using the user's own AI!).
5. **Day-21 paywall + web checkout** (Stripe / Razorpay with RevenueCat double-billing guard).
6. **App download & sync nudge** (neutral, store-compliant copy: save your plan, scan plate photos, track offline on iOS/Android using the same email).

---

## 2. Requirements & Architecture

### FR-V2-1: 1-Click Connect via RFC 7591 Dynamic Client Registration (`POST /oauth/register`)
- Advertise `registration_endpoint: "<baseUrl>/oauth/register"` in `/.well-known/oauth-authorization-server`.
- **Security guardrails (critical):**
  - Only accept `redirect_uris` matching verified **HTTPS assistant callback hosts** (allowlist: `oauth-redirect.googleusercontent.com`, `chatgpt.com`, `claude.ai`, plus `http://localhost` only outside production).
  - Issue public PKCE-only clients (`token_endpoint_auth_method: "none"`, `S256` mandatory, scoped strictly to `MCP_SCOPES`).
  - Dedicated strict IP rate limit (`oauthRegisterLimit`: e.g., `20/hr/IP`).
  - Store registered clients in `mcp_oauth_clients` with `clientId = "dcr_<uuid>"` (auto-expirable / prunable if unused).
- Result: ChatGPT ("DCR" automatically turns **Available**!) and Gemini connect with **zero Client ID typing and zero manual DB seeding**.

### FR-V2-2: Google & Apple Sign-In on `/oauth/authorize`
- Update `renderSignInRequiredPage()` in `server/src/mcp/html.ts`:
  - Render **"Continue with Google"** and **"Continue with Apple"** buttons (only shown when configured in `authProviders`) alongside the existing Email OTP form.
  - Reuse Better Auth's social flow cleanly, redirecting back to the **exact same** `/oauth/authorize?...` query string (same-origin verified!) so the user lands directly on **Allow access** with a single tap.

### FR-V2-3: Zero-Jargon, Natural-Language Tools & Onboarding
- **`idempotencyKey` becomes optional** on `log_meal_structured` / `log_workout_structured` (server deterministically derives one from `userId + dayBucket + normalized name + macros` when omitted so retries stay deduped while users just say *"I had 2 eggs"*).
- **`mcp_onboarding` (Step-by-step guided onboarding, matches mobile app!):**
  - Accepts **any partial subset** (including `{}`), persists `user_sync_state.profile.mcpDraft` incrementally, and advances through a **6-step pure state machine** (`server/src/mcp/onboardingStep.ts`):
    1. Goal (`lose` / `gain` / `maintain`)
    2. Biological sex & age
    3. Height & weight (optional target weight)
    4. Dietary preference & allergies
    5. Monthly food budget (and region/country)
    6. Workout days/week & equipment
  - Each turn returns **ONE short friendly question** (`askNow`) + `quickReplies` — never a form dump.
  - On completion, clears `mcpDraft`, computes deterministic targets via `shared/nutrition/computeNutritionTargets.ts` (`heightMeters = heightCm / 100`), saves `user_sync_state.profile`, starts the durable 21-day free trial, and returns a clickable `ripeApp.markdownLink` pointing to `/open/plan`.
- **`start_ripe` MCP Prompt:** Registered via `server.registerPrompt("start_ripe", ...)` so hosts can kick off the 1-question-at-a-time onboarding flow in one tap.
- Add **`get_21_day_plan`** tool (deterministic, **`$0` Gemini API cost!**):
  - Reuses `generateMealPlanAsync` (7-day varied plan with Week 1 / Week 2 / Week 3 deterministic progression tips) + `generateWorkoutPlan` (weekly split + Week 1–3 progression targets).
  - Returns compact structured JSON so **the user's own Gemini/ChatGPT AI** narrates, swaps ideas, explains cooking steps, and coaches them for 21 days!
  - Embeds a compact `ripeApp` block with clickable `openAppUrl`, `openPlanUrl`, and `markdownLink` redirecting to Ripe.
- Add **`GET /open` and `GET /open/:section` (`home`, `plan`, `log`, `upgrade`)** (`server/src/mcp/openPage.ts`):
  - Server-rendered HTTPS redirect/deep-link landing pages targeting `ripe://`, `ripe://plan`, `ripe://log`, and `ripe://billing`, plus iOS/Android store buttons when `RIPE_IOS_STORE_URL` / `RIPE_ANDROID_STORE_URL` are configured.
  - Tool responses attach section-specific `markdownLink` targets: `plan` (`onboarding`, `21-day plan`, `swap_meal`), `log` (`log_meal_structured`, `log_workout_structured`), `upgrade` (trial/paywall/checkout), and `home` (`get_today_summary`).
- Add strict `RIPE_MCP_INSTRUCTIONS` in `new McpServer(..., { instructions })` so Gemini/ChatGPT **automatically** follows 4 rules:
  1. One question at a time (`mcp_onboarding({})` → `askNow` + `quickReplies`; never JSON/field names).
  2. Immediately call `get_21_day_plan` after `onboarded: true` and narrate warmly.
  3. Always render `ripeApp.markdownLink` or `checkoutUrl` as a clickable markdown link in replies.
  4. Easy natural-language meal/workout logging (omit `idempotencyKey`).

### FR-V2-4: 21-Day Free Trial → Paywall Flow (`MCP_FREE_TRIAL_DAYS=21`)
- Track trial start durably (reuse `user.createdAt` or `mcp_trial_started_at` — let's use a durable `quota_usage` marker `mcp:trial_start:<userId>` or `user.createdAt` so clearing Valkey cannot reset the 21-day window!).
- **Days 1–21 (`trial_active`):**
  - Free users get: `mcp_onboarding`, `get_21_day_plan`, `get_today_summary`, `lookup_barcode`, `check_meal_feasibility`, `swap_meal`, and conversational meal/workout logging (all deterministic, **`$0` Ripe Gemini cost**!).
  - Pro-only AI tools (`ask_ripe_coach`, custom AI recipes, full adaptive recalibration) still show Pro upgrade with web checkout link (or stay optional while user's own Gemini/ChatGPT handles Q&A).
- **Day 22+ (`trial_expired`, non-Pro):**
  - Returning/new plan generation, swaps, and logging return `McpUpgradeRequired` with a friendly message, **Stripe/Razorpay web checkout link** (RevenueCat double-billing guard intact!), and the option to download/sign into the Ripe mobile app.
- Keep `MCP_ACCESS_MODE` supporting `"trial_21d"` (new default), `"freemium_funnel"`, and `"pro_only"` (kill switch).

### FR-V2-5: App Download & Sync Funnel
- Include a compact `ripeApp` block in onboarding, 21-day plan, and paywall tool responses:
  - `message`: *"Want photo plate scanning, barcode camera, offline logging, and reminders? Download Ripe and sign in with the same email — your plan and logs sync automatically."*
  - `iosUrl` / `androidUrl` (configurable via env `RIPE_IOS_STORE_URL` / `RIPE_ANDROID_STORE_URL`).
  - Strictly **never** add web-checkout steering inside the iOS/Android mobile app (App Store / Play Store compliance).

---

## 3. Exact File Plan

| Layer | Path | Action | Purpose |
| --- | --- | --- | --- |
| `shared/` | `shared/mcp.ts` | `UPDATE` | Add `"trial_21d"` access mode, `McpAppCta`, onboarding/21-day plan tool names |
| `server/` | `server/src/env.ts` | `UPDATE` | Add `MCP_FREE_TRIAL_DAYS` (default `21`), `RIPE_IOS_STORE_URL`, `RIPE_ANDROID_STORE_URL`, `MCP_DCR_ALLOWED_HOSTS` |
| `server/` | `server/src/mcp/dcr.ts` | `NEW` | RFC 7591 `registerDynamicOauthClient()` with strict host allowlist + PKCE-only enforcement |
| `server/` | `server/src/mcp/html.ts` | `UPDATE` | Add **Continue with Google** & **Continue with Apple** buttons on `/oauth/authorize` + clean consumer styling |
| `server/` | `server/src/mcp/onboardingStep.ts` | `NEW` | Pure 6-step onboarding state machine returning one `askNow` + `quickReplies` per turn |
| `server/` | `server/src/mcp/onboardingTools.ts` | `NEW` | Incremental `mcp_onboarding` (draft persisted in `user_sync_state.profile.mcpDraft`) + deterministic `get_21_day_plan` |
| `server/` | `server/src/mcp/openPage.ts` | `NEW` | Server-rendered `/open` and `/open/:section` HTTPS deep-link redirect pages (`ripe://`, `ripe://plan`, `ripe://log`, `ripe://billing`) |
| `server/` | `server/src/mcp/trial.ts` | `NEW` | Durable 21-day trial window helper + `buildAppCta(config, section?)` returning clickable `openAppUrl`, `openPlanUrl`, `markdownLink` |
| `server/` | `server/src/mcp/toolSchemas.ts` | `UPDATE` | Make `idempotencyKey` and `mcp_onboarding` fields optional; add `get_21_day_plan` schema |
| `server/` | `server/src/mcp/tools.ts` | `UPDATE` | Wire `trial_21d` gating + auto-derived idempotency keys + section-specific `ripeApp` links |
| `server/` | `server/src/mcp/proTools.ts` | `UPDATE` | Unlock `swap_meal` during 21-day trial; add `ripeApp` links (`plan` / `upgrade`) |
| `server/` | `server/src/mcp/server.ts` | `UPDATE` | Add 4-rule `RIPE_MCP_INSTRUCTIONS` + `start_ripe` prompt + register new tools |
| `server/` | `server/src/routes/mcpRoutes.ts` | `UPDATE` | Add `POST /oauth/register`, `GET /oauth/social`, `GET /open`, `GET /open/:section`, advertise `registration_endpoint` |
| `server/` | `server/test/mcpV2.test.ts` | `NEW` | DCR host allowlist + registration, optional idempotency key, step-by-step 1-question onboarding, 21-day plan (`$0` LLM), Day-22 paywall, `/open` pages |

---

## 4. Open Decisions (Confirm Before Coding)

1. **Trial mode default:** Switch default `MCP_ACCESS_MODE` to `"trial_21d"` (`21` free deterministic days → paywall), keeping `"freemium_funnel"` and `"pro_only"` as env fallbacks?
2. **DCR host allowlist:** Default `MCP_DCR_ALLOWED_HOSTS` to `oauth-redirect.googleusercontent.com,chatgpt.com,claude.ai` (plus `http://localhost` in dev only)?
3. **App store URLs:** Use placeholder env vars `RIPE_IOS_STORE_URL` / `RIPE_ANDROID_STORE_URL` until App Store / Play Store links are live?
4. **Google/Apple OAuth on `/oauth/authorize`:** Confirm redirecting through Ripe's existing Better Auth social endpoints (`google` / `apple` when env keys are configured, hidden cleanly when unconfigured)?
5. **Commit v1 first?** Commit current verified v1 changes on `feat/mcp-plugin` as a clean checkpoint before implementing v2?
