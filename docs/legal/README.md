# Legal and help pages

Drafts written from what the code does (checked 2026-12-20). **Don't publish them until a lawyer has reviewed them** and every `[BRACKET]` is filled in.

- [privacy.md](privacy.md)
- [terms.md](terms.md)
- [help.md](help.md), which includes the web account-deletion page Google Play asks for

Find the open gaps with `grep -n "\[[A-Z]" docs/legal/*.md`.

## Fix or confirm before publishing

1. **Gemini must be on a paid plan.** `server/src/ai/gemini.ts` also works with a free key, and on the free tier Google can use what is sent to improve its products. The policy can't make its "no training" promise on that tier.
2. **Link the Privacy Policy from the consent step.** Onboarding asks for a yes to health details (`OnboardingConsent.tsx`, saved as `healthConsentAt`), but the page has no address to link to yet. People who set up Ripe before this step existed have not been asked.
3. **Requests for a copy of your data.** There is no export in the app, by choice. Many laws still give people a copy when they ask, so the policy offers it by email.
4. **Deleting an account doesn't reach PostHog, Sentry or RevenueCat.** Handle those by hand or add it to the delete route.

## Already built

- Usage statistics and app crash reports are off until someone turns them on, and the server links its own events to a person only when they are on.
- Food problem reports are deleted after 90 days, like corrections and requests.

## Keep in step with the code

Update the policy when any of these change: a new outside service, what the coach is sent (`lib/coach/useCoachContext.ts`), what is backed up (`lib/sync/syncPayload.ts`), how long data is kept, or Health Connect permissions.
