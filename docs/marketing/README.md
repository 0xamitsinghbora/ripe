# Ripe Marketing & Funnel Documentation

> **Owner:** Growth / Product · **Last Updated:** `2026-12-25`
> **Related Docs:** [`docs/pricing/01_global_rollout_master_plan.md`](../pricing/01_global_rollout_master_plan.md) · [`docs/pricing/03_paywall_retention_ai_cost_engineering.md`](../pricing/03_paywall_retention_ai_cost_engineering.md) · [`docs/specs/mcp-plugin/v2-consumer-funnel.md`](../specs/mcp-plugin/v2-consumer-funnel.md) · [`docs/specs/future-ideas/video-debunk-plugin.md`](../specs/future-ideas/video-debunk-plugin.md)

## Docs in This Folder

1. [`01_ai_plugin_funnel_strategy.md`](./01_ai_plugin_funnel_strategy.md) — Should Ripe use ChatGPT/Gemini plugins, why `Ad → Plugin → App` hurts paid ROAS, the recommended 2-track funnel architecture, UGC creative playbook, and store compliance rules.
2. [`02_mcp_funnel_implementation_and_metrics.md`](./02_mcp_funnel_implementation_and_metrics.md) — Every funnel change implemented in code, PostHog event taxonomy & conversion KPIs, and ChatGPT/Gemini directory listing copy (SEO/AEO).
3. [`03_email_lifecycle_playbook.md`](./03_email_lifecycle_playbook.md) — 4-email Resend lifecycle sequence (triggers, copy templates, compliance guardrails) bridging plugin users to mobile app installs and web upgrades.

## TL;DR

- **Keep the ChatGPT/Gemini MCP plugins live** — deterministic tools cost `$0` in Ripe LLM tokens, drive free organic directory discovery, deepen Pro retention, and unlock 0%-commission web checkout (Stripe / Razorpay).
- **Never point paid ads at `Ad → Plugin → App`** — send paid spend to **Web Quiz (web2app)** or **App Store** (`AU / CA / UK / SG → US`, `$0` paid in India). Feature ChatGPT/Gemini inside UGC ads as the differentiator, not as the landing destination.
- **Convert organic plugin users faster** — 3-turn region-aware onboarding with an instant calorie/protein preview, **Days 1–3 plan preview** in chat (full 21-day rotation + photo logging inside Ripe), **`7`-day default starter trial** (configurable via `MCP_FREE_TRIAL_DAYS`), pain-triggered deep links, OS-smart `/open` bridge with PostHog attribution, and automated lifecycle emails.
