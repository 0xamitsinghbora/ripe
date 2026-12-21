# ISSUE-0030: `GET /health` takes 316–423 ms on local LAN and is polled repeatedly

| Field | Value |
| --- | --- |
| **ID** | `ISSUE-0030` |
| **Status** | `open` |
| **Priority** | **P2** |
| **Persona** | Both (Backend / App) |
| **Area** | Server `GET /health` & client health polling |
| **Found** | 2026-12-21 (Release APK v1.2.1 on Android 13 `irobpz7tjj4dtkw4`, `1080×2400`) |

## Summary

Local LAN `GET /health` calls consistently take 316–423 ms (vs 0–12 ms for non-LLM POST endpoints) and fire repeatedly during onboarding and tab navigation.

## Steps to Reproduce

1. Watch `npm --prefix server run dev` logs while going through onboarding and opening Today/Food.

## Actual Behavior

- `GET /health` took `316ms`, `318ms`, `333ms`, `335ms`, `342ms`, `344ms`, `415ms`, `423ms` across repeated polls (vs `POST /v1/nutrition/recalibrate` `1–11ms`, `GET /v1/auth/providers` `0–1ms`).

## Expected Behavior

- Investigate what `/health` awaits on each request (e.g., DB/S3/Valkey round-trip or remote check), cache lightweight status if appropriate, and reduce redundant client polling.

## User Impact

Unnecessary latency and server load on every app session.

---
Back to [TRACKER.md](./TRACKER.md)
