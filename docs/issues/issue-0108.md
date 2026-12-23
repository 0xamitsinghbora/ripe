# ISSUE-0108: `TRUSTED_PROXY=none` default collapses all users behind a load balancer into one rate-limit bucket

| Field | Value |
| --- | --- |
| **ID** | `ISSUE-0108` |
| **Status** | `open` |
| **Priority** | **P0** |
| **Persona** | All users behind any reverse proxy, CDN, or load balancer |
| **Area** | `server/src/env.ts`, `server/src/app.ts`, `server/src/clientIp.ts` |
| **Found** | 2026-12-23 (Live HTTP stress test + codebase audit) |

## Summary

`TRUSTED_PROXY` defaults to `"none"`, causing `resolveClientIp` to read the socket address instead of forwarded client IP headers. Behind any load balancer or reverse proxy (Nginx, ALB, Fly, Cloud Run, Cloudflare), every user shares the balancer's single IP bucket — capping the entire app at `30` AI calls/hour and `60` plan calls/hour total.

## Steps to Reproduce

1. Boot `createApp` with `trustedProxy: "none"` (the default in `server/src/env.ts:125-135`).
2. Send `100` concurrent `POST /v1/plans/meal` requests with distinct `X-Forwarded-For` headers (`203.0.113.0..99`) through one socket peer (simulating a load balancer).
3. Observe HTTP statuses returned.

## Actual Behavior

- Stress test result (`c=20`, `100` requests from distinct `X-Forwarded-For` IPs): **`200: 60`, `429: 40`** (34.5 RPS, p50 `866.7 ms`, p95 `1,072.2 ms`).
- On AI endpoints (`aiLimit`: `30/hour` at `server/src/app.ts:704`), the 31st request across *all* users in the same hour returns `429 rate_limited`.
- `authOtpIpLimit` (`30/hour`) and `authAttemptLimit` (`30/hour`) similarly lock out sign-ins globally behind a proxy.

## Expected Behavior

- Production deployments must explicitly configure `TRUSTED_PROXY` (`cloudflare` or hop count `1..10`) to match the ingress topology.
- Fail fast or emit a prominent startup warning in `NODE_ENV=production` when `TRUSTED_PROXY=none` is still set (or document/enforce it in deployment manifests).
- Consider keying authenticated rate limits by `user.id` in addition to client IP so users behind carrier NAT (CGNAT) don't collide either.

## Impact

Effectively limits production traffic behind a load balancer to a handful of users per hour before everyone starts receiving `429 Too Many Requests` on meal plans, AI logging, and OTP sign-in.

---
Back to [TRACKER.md](./TRACKER.md)
