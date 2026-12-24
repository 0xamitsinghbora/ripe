# Future Idea — Video Debunk & Truth Check (Gemini / ChatGPT / Web Plugin)

> **Status:** `Future Idea / Parked` (explicitly removed from the Ripe mobile app)
> **Created:** `2026-12-24`
> **Related Active Specs:** [Share Recipe](../share-recipe-suggest/requirements.md) · [Share Workout](../share-workout-debunk/requirements.md)

---

## 1. Concept

**Idea:** Share a short-form health, nutrition, supplement, or fitness video (YouTube Shorts, Instagram Reels, TikTok, etc.) to get a calm, evidence-based debunk and truth check ("what's true, what's misleading, and what to do instead").

## 2. Why Not Inside the Ripe Mobile App

- Keeping the Ripe app tightly focused on **actionable daily execution**:
  - **Share recipe → Ripe:** Save recipe, check fit against your goal/diet, customize it, and suggest it in your diet plan.
  - **Share workout → Ripe:** Save workout, flag injury/volume/myth issues, customize it, and suggest it in Train.
- General video fact-checking is better suited as a **lightweight external plugin / extension / custom action** inside **Gemini, ChatGPT, and/or a web UI**, where users already browse/ask broad questions and can share videos or transcripts without bloating the mobile app or its AI cost budget.

## 3. Planned Direction (When Revisited)

- Build a **Gemini extension / ChatGPT Action / GPT / web UI plugin** (instead of adding screens or routes to the Ripe app).
- Core guardrails to keep:
  - Compliant intake only (public metadata/captions, pasted transcript, or user-picked screenshots — no bypassing logins, CAPTCHAs, or anti-bot walls).
  - Calm, neutral tone: critique **claims, never creators**.
  - Zero fabricated citations/DOIs/PubMed IDs; include a clear medical/eating-disorder safety notice.
  - Optional handoff deep-link back into Ripe when a video turns out to be a **recipe** (`ripe://app/(mealPlan)/import`) or **workout** (`ripe://app/(workout)/import`).
  - Keep any future backend endpoint tenant-neutral (zero user PII, cacheable by canonical video ID).

## 4. Open Questions (For Later)

- [ ] Which platform ships first: ChatGPT GPT/Action, Gemini extension, or standalone web page?
- [ ] Reuse Ripe's deterministic myth rules or host as a separate lightweight service/endpoint?
- [ ] Add a clean "Save this recipe/workout in Ripe" handoff CTA to drive organic installs back to the mobile app?
