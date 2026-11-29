# 0001 — Backend server owns AI, food data, plans and user data

Status: accepted (2026-11-29)

## Context

The Expo app did almost everything itself: on-device CLIP food recognition (a
93 MB model), a bundled 3 MB USDA FDC database, Open Food Facts calls, text
meal parsing, ~3,500 lines of offline meal/workout plan generators, and all
user data in MMKV with no accounts. A thin Python/FastAPI server wrapped
Ollama, and its API key shipped inside the app bundle.

We want the shape of a typical health app (Cal AI, Hevy, Cronometer): an
account, data that survives a lost phone and follows you to a new one,
server-side AI and food search, and a client that still logs offline.

## Decision

1. **One TypeScript server** (`server/`, Hono on Node) replaces the Python
   server, so the existing TS logic moves over unchanged instead of being
   ported.
2. **The server owns:** photo/text/barcode meal analysis (a hosted model
   behind a small `Ai` interface: Google Gemini by default for its free tier,
   Claude as an alternative; it replaced a local Ollama model), FDC search with query pins, Open Food Facts lookups (cached),
   meal-plan and workout-plan generation (LLM first, template engine as the
   server-side fallback), and photo storage.
3. **Accounts:** every install silently gets a guest account. Signing in with
   an email code either *upgrades* the guest (new email: keep everything) or
   *switches* to an existing account (local synced data is replaced by the
   account's). Access tokens are short-lived JWTs; refresh tokens are opaque,
   hashed and rotated. No API key ships in the app.
4. **User data is server-authoritative and offline-first.** MMKV stays the
   local store, so screens and hooks are unchanged. A sync engine watches
   MMKV keys, diffs them into records, queues changes in an outbox, pushes
   them, and pulls changes made elsewhere. Conflicts resolve per record by
   last write wins. The server gives each user a sequence that it increments
   under a row lock, so the pull cursor never skips a commit.
5. **`shared/`** holds the types and pure nutrition maths used by both sides.
   It has no dependencies. Body and target calculations stay in the client
   for instant previews.
6. **Device-local only:** theme, language, units, the in-progress workout
   session, and the real-time scale OCR (it reads the camera every frame).

## Consequences

- The app loses ~97 MB of bundled models and data, and `react-native-executorch`
  is kept only for scale OCR.
- Photo analysis, barcode lookups and plan generation need a connection;
  offline, the meal is saved with `status: "error"` and can be retried.
  Manual logging, editing and every tracker keep working offline and sync later.
- Postgres in production; embedded PGlite in development (no install).
- The server needs a Gemini (free tier) or Anthropic API key. Model calls
  use quota or money, so they are rate-limited per user.
