# Requirements Spec — `<Feature Name>`

> **Status:** `Draft` | `In Review` | `Approved` | `Implemented` | `Superseded`
> **Issue(s):** `ISSUE-XXXX` (see `docs/issues/TRACKER.md`)
> **Owner:** `<name>` · **Created:** `YYYY-MM-DD` · **Last Updated:** `YYYY-MM-DD`
> **Related Docs:** [HLD](./hld.md) · [LLD](./lld.md)

---

## 1. Problem & Goal

- **Problem statement:** What user or business problem are we solving?
- **Target user / segment:** Who benefits (e.g., free Tier-3 India, paid Tier-1, cook/family member, iOS/Android)?
- **Proposed outcome:** One-paragraph description of the desired end state.
- **Out of scope:** Explicit list of what this spec does **not** include.

---

## 2. Functional Requirements

Number every requirement so HLD, LLD, and test cases can trace back to it.

| ID | Priority | Requirement | Affected Layer (`shared` / `server` / `lib` / `app`) |
| --- | --- | --- | --- |
| FR-1 | Must | `<user or system behavior>` | `<layer>` |
| FR-2 | Must | `<offline / degraded behavior if server unreachable>` | `<layer>` |
| FR-3 | Should | `<secondary behavior>` | `<layer>` |

### User Flows & Edge Cases
- **Happy path:** Step-by-step flow.
- **Offline / poor network:** How MMKV local persistence or fallbacks behave.
- **Empty / zero / boundary states:** Missing nutrition values, unit conversions (`lib/units/`), timezone midnight rollover, duplicate taps.
- **Entitlement & quota behavior:** Free (Tier 1 lifetime / Tier 3 daily) vs. Pro (`EVERYONE_PRO=false` in prod).

---

## 3. Non-Functional Requirements (NFRs)

Reference baseline targets in [`docs/architecture/HLD.md`](../architecture/HLD.md) (100k MAU target architecture).

| Category | Target / Constraint | Notes |
| --- | --- | --- |
| **Scale** | Up to 100k MAU (specify burst profile, e.g., meal-time spikes) | |
| **Latency** | Non-AI API p95 `< target ms` · AI route p95 `< target ms` | |
| **Availability** | Target uptime & graceful degradation when Gemini/Valkey/S3 is down | |
| **AI Cost Budget** | Max estimated Gemini tokens/call and monthly cost per active user | Must justify why deterministic logic cannot handle this |
| **Performance (Mobile)** | Cold start, scroll/render budget on mid-range Android | |
| **Observability** | Key PostHog events (consent-gated) & Sentry error tags | |

---

## 4. Business Constraints

- **Monetization / tier gating:** Does this require Ripe Pro, consume AI quota, or affect billing SKUs (`shared/pricing/catalog.ts`)?
- **Regional / cultural rules:** Indian diet/fasting/festivals, katori/household units, non-veg/veg/Jain/allergen safety, multi-region pricing.
- **Platform parity:** Android (Health Connect) and iOS (HealthKit / Apple Sign-In) constraints; local-only Android verification rule.
- **Dev vs. Prod separation:** Behavior under `EVERYONE_PRO=true` (dev only) vs. `EVERYONE_PRO=false` (prod).
- **Dependencies:** Confirm no new npm dependency is added without explicit rationale and approval.

---

## 5. Security & Safety Requirements

- [ ] Authentication & authorization verified (which role/owner may read/mutate this resource; cross-user isolation).
- [ ] Rate limiting & AI quota enforcement specified (IP limit + per-user quota + global daily budget circuit breaker).
- [ ] Input validation & size bounds defined (Zod schemas, file/body limits, SSRF checks for URLs).
- [ ] Untrusted content / prompt-injection handling specified (if touching Gemini prompts or external URLs/images).
- [ ] Secrets handling confirmed (no secrets in app bundle, logs, or git; new env vars documented in `.env.example`).
- [ ] App permissions & store policies checked (no unapproved camera/mic/health/notification permissions).

---

## 6. Measurable Success Criteria

How will we know the feature succeeded after release?

| Metric | Baseline | Target | Measurement Source |
| --- | --- | --- | --- |
| `<e.g., task completion rate>` | `<current>` | `<goal>` | PostHog / DB / Eval |
| `<e.g., user edit rate on AI output>` | `<current>` | `<goal>` | `meal_corrections` / PostHog |
| `<e.g., error rate>` | `<current>` | `<goal>` | Sentry / server logs |

---

## 7. Open Questions

- [ ] `<Question 1 — owner & due date>`
- [ ] `<Question 2 — owner & due date>`

---

## 8. Human Validation (Mandatory Before HLD / Implementation)

> **Hard gate:** Do **not** begin HLD/LLD implementation or write application code until a human signs off below.

- **Reviewer:** `<name>`
- **Decision:** `[ ] Approved` · `[ ] Approved with changes` · `[ ] Needs revision`
- **Date:** `YYYY-MM-DD`
- **Notes / Constraints Confirmed:** `<comments>`
