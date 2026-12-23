# Legal and help pages

The text lives in `shared/legal/` (`privacy.ts`, `terms.ts`, `help.ts`). The app shows it in You → Account, data and help and in onboarding, and the server serves the same text at `/privacy`, `/terms` and `/help`. The account-deletion page Google Play asks for is `/help#delete-your-account`.

**These are drafts with example details.** Before launch:

1. Replace every value in `shared/legal/company.ts`.
2. Have a lawyer review the three pages, and confirm the promises below.
3. Set `isExample` to `false`, which removes the draft note from every page.

## Promises made up to fill the gaps

Check that each is true, or change it:

- Replies within 2 working days; privacy and deletion requests within 30 days.
- Web plans are cancelled by email, with a full refund within 7 days of the first payment.
- A refund for unused time if an important paid feature is removed; liability limited to the last 12 months' payments.
- Statistics and crash reports kept up to 12 months; server backups cleared within 30 days.
- Gemini is on paid terms that rule out training (see 1 below).

## Fix or confirm before publishing

1. **Gemini must be on a paid plan.** `server/src/ai/gemini.ts` also works with a free key, and on the free tier Google can use what is sent to improve its products. The policy can't make its "no training" promise on that tier.
2. **Ask people who already use Ripe.** Onboarding asks for a yes to health details (`OnboardingConsent.tsx`, saved as `healthConsentAt`) and links the policy. People who set up Ripe before this step existed have not been asked.
3. **Requests for a copy of your data.** There is no export in the app, by choice. Many laws still give people a copy when they ask, so the policy offers it by email.
4. **Deleting an account doesn't reach PostHog, Sentry or RevenueCat.** Handle those by hand or add it to the delete route.

## Already built

- Usage statistics and app crash reports are off until someone turns them on, and the server links its own events to a person only when they are on.
- Food problem reports are deleted after 90 days, like corrections and requests.

## Keep in step with the code

Update the policy when any of these change: a new outside service, what the coach is sent (`lib/coach/useCoachContext.ts`), what is backed up (`lib/sync/syncPayload.ts`), how long data is kept, or Health Connect permissions.

## Exercise guides & third-party attribution

- Exercise demos use Ripe-owned, watermark-free short videos hosted on YouTube via privacy-enhanced embeds (`youtube-nocookie.com`). No `previews.movekit.com` watermarked media or `free-exercise-db` photos are shipped.
- When offline renders or exported muscle paths derived from [`robin38n/human-muscle-rig`](https://github.com/robin38n/human-muscle-rig) are published (in-app or on YouTube), credit **Robin Neubauer** and **BodyParts3D / Database Center for Life Science (DBCLS)** under **CC BY 4.0** (both in the YouTube description and in the app's help/about page).
- If any gym-slang aliases or metadata from [`movekit-dev/exercise-database`](https://github.com/movekit-dev/exercise-database) are imported later, credit **MoveKit (`movekit.com`)** under **CC BY 4.0**.
