# Context: Auth, Sessions & Security Boundaries

Load this file when working on authentication, user sessions, OAuth, OTP, account deletion, family access, or app attestation.

## Key Files
- Server auth factory: `server/src/auth/auth.ts`
- App attestation verifier: `server/src/auth/attestation.ts`
- Auth & sync routes: `server/src/routes/authAndSync.ts`
- Route guard helpers: `server/src/app.ts` (`requireAuth`, `beforeAiCall`, rate limiters)
- Billing & region: `server/src/routes/billingRoutes.ts`, `server/src/services/entitlements.ts`
- Client auth & secure storage: `lib/auth/` (`secureTokenStorage`, `sessionStore`), `app/auth/callback.tsx`

## How It Works
- **Better Auth** mounted at `/api/auth/*` with Drizzle adapter (`user`, `session`, `account`, `verification`).
- **Plugins:** `bearer()` (mobile Bearer tokens; `30d` expiry, `24h` updateAge) and `emailOTP()` (6-digit OTP, `10m` expiry).
- **Social providers:** Apple (`APPLE_CLIENT_ID`, `APPLE_APP_BUNDLE_ID`) and Google (`GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`). `accountLinking.enabled = true` across `google`, `apple`, `email-otp`.
- **OTP delivery:** Uses Resend when `RESEND_API_KEY` is set. In production (`allowLocalOtpFallback: false`), fails closed if `RESEND_API_KEY` is missing. In local dev, logs OTP to stdout.
- **Why `disableOriginCheck` & `disableCSRFCheck` are `true`:** Native iOS/Android HTTP clients omit `Origin` headers and authenticate via `Authorization: Bearer <token>`, not browser cookies. Do **not** re-enable cookie-based auth without restoring origin/CSRF checks.
- **Quota tombstone hook:** On `DELETE /v1/me`, `recordQuotaTombstone` saves HMAC-SHA256 email hash + usage counts in `quota_tombstones`. On `user.create.after`, `restoreQuotaFromTombstone` restores prior usage so delete + re-signup cannot reset free AI limits.
- **Region & quota day key:** Stored server-side on `user.region` (`POST /v1/me/region`) so clients cannot spoof timezones to reset daily quotas.

## App Attestation & Rate Limits
- Optional HMAC verifier (`APP_ATTEST_SECRET`, header `X-App-Attest` or `X-Play-Integrity`): `v1.<timestampMs>.<nonce>.<hexSig>`, ±5 min window, single-use nonce replay protection in Valkey (`attest:nonce:*`) with in-memory fallback.
- Exempt paths: `OPTIONS`, `/v1/webhooks/*`, `/v1/auth/oauth/start`, `/v1/auth/oauth/complete`.
- Auth rate limits (`server/src/app.ts`):
  - `authOtpIpLimit`: 30/hr/IP on `/api/auth/email-otp/send-verification-otp`
  - `authOtpEmailLimit`: 5/hr/email on `/api/auth/email-otp/send-verification-otp`
  - `authAttemptLimit`: 30/hr/IP on `/api/auth/sign-in/*`, `/api/auth/email-otp/*`, OAuth exchange/link-ticket, session revoke

## Dev vs. Prod Rules
- `AUTH_REQUIRED` defaults to `false` in dev/test and `true` in production (`NODE_ENV=production`).
- `BETTER_AUTH_SECRET` must be >=32 bytes random in prod (env schema enforces >=16 chars, required in prod when `AUTH_REQUIRED=true`).
- Never skip `userId` scoping on DB queries (`user_sync_state`, `photos`, `family_members`, `subscriptions`).
