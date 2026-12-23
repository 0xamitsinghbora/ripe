# Self-Hosted Stack Runbook

Ripe self-hosts 5 components on existing infrastructure (~2–3 GB RAM extra on the VPS), keeping **Gemini**, **PostHog Cloud**, **Resend/SES**, and **Cloudflare R2** (in prod) managed.

| Component | Local URL / Entry | Purpose |
| --- | --- | --- |
| **Expo Updates v1** | `http://localhost:8000/updates/manifest` | RSA-SHA256 signed OTA updates inside `ripe-api` + RustFS `ripe-ota` bucket (no 7-day expiry) |
| **Local Android Build Runner** | `npm run android:build` / `android:build:clean` | Replaces EAS Build for Android APKs & Play Store AABs (`dist-builds/`) |
| **Uptime Kuma** | `http://localhost:3001` | HTTP/TCP uptime checks & alerts for `/health`, `/updates/manifest`, Postgres, Valkey, S3 |
| **Beszel Hub (+ Agent)** | `http://localhost:8090` | Lightweight CPU, RAM, disk, and Docker container metrics |
| **GlitchTip** | `http://localhost:8080` | Drop-in Sentry replacement (reuses Postgres `glitchtip` DB + Valkey `/1`, 30-day event retention) |

---

## 1. Start / Stop the Ops Stack

```powershell
npm run ops:up       # starts Uptime Kuma, Beszel Hub, GlitchTip (single-process + db-init + migrate)
npm run ops:down     # stops ops + ops-agent containers (volumes preserved)
```

Before production deployment in Coolify, set a strong random `GLITCHTIP_SECRET_KEY` (32+ bytes) and `GLITCHTIP_EMAIL_URL` (Resend/SES SMTP).

---

## 2. GlitchTip (Replaces Sentry)

1. Open `http://localhost:8080` (first time: create an admin superuser without opening public signup):
   ```powershell
   docker exec -it ripe-glitchtip python manage.py createsuperuser
   ```
2. Create an organization (e.g., `ripe`) and two projects: `ripe-mobile` (React Native) and `ripe-server` (Node).
3. Copy each project's **DSN** into:
   - Root `.env`: `EXPO_PUBLIC_SENTRY_DSN=<mobile-dsn>`, `SENTRY_URL=http://localhost:8080`, `SENTRY_ORG=ripe`, `SENTRY_PROJECT=ripe-mobile`
   - `server/.env`: `SENTRY_DSN=<server-dsn>`
4. Retention is capped via `GLITCHTIP_MAX_EVENT_LIFE_DAYS=30` so Postgres disk usage stays bounded.

*(No code changes are needed — `app.config.ts` already passes `SENTRY_URL` to `@sentry/react-native/expo`.)*

---

## 3. Uptime Kuma

1. Open `http://localhost:3001` and create your admin login.
2. Add monitors (using Docker internal hostnames when running inside Compose):
   - **Ripe API Health:** `http://api:8000/health` (interval 60 s)
   - **OTA Manifest:** `http://api:8000/updates/manifest` (add headers `expo-protocol-version: 1`, `expo-platform: android`, `expo-runtime-version: smoke`, `expo-channel-name: preview`)
   - **GlitchTip:** `http://glitchtip:8000/_health/`
   - **Postgres TCP:** `postgres:5432`
   - **Valkey TCP:** `valkey:6379`
   - **RustFS S3:** `http://s3:9000/health`

---

## 4. Beszel (VPS & Docker Metrics)

1. Open `http://localhost:8090` and create your admin account.
2. Click **Add System** → copy the generated `KEY` and `TOKEN`.
3. Put `BESZEL_KEY` and `BESZEL_TOKEN` into `.env` (or Coolify env), then start the agent:
   ```powershell
   docker compose --profile ops-agent up -d beszel-agent
   ```

---

## 5. Local Android Build Runner (Replaces EAS Build for Android)

```powershell
# Preview APK (with clean prebuild so fingerprint runtimeVersion matches exactly)
npm run android:build:clean -- --channel preview --install

# Play Store AAB for production release
npm run android:build:clean -- --channel production --aab
```

Artifacts and matching `runtimeVersion` metadata JSON files are written to `dist-builds/` (git-ignored). Pair with `npm run ota:publish -- --channel <channel> --platform android`.

---

## 6. Self-Hosted OTA Updates

See [docs/specs/self-hosted-updates/lld.md](../specs/self-hosted-updates/lld.md). Quick commands:

```powershell
npm run ota:keygen
npm run ota:publish -- --channel preview --platform android --message "fix header"
npm run ota:list -- --channel preview --platform android
```
