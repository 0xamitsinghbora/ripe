# ISSUE-0124: Docker `chown -R node:node /app/server` slows builds (69.4 s) & bloats images (1.1 GB × 2)

| Field | Value |
| --- | --- |
| **ID** | `ISSUE-0124` |
| **Status** | `open` |
| **Priority** | **P2** |
| **Persona** | Developers / CI/CD & deployments |
| **Area** | `server/Dockerfile`, `docker-compose.yml` |
| **Found** | 2026-12-23 (Real `docker compose --profile full up -d --build`) |

## Summary

`server/Dockerfile:25` runs `RUN mkdir -p /app/server/data/photos && chown -R node:node /app/server` after `npm ci` and `COPY`, taking **69.4 s** and duplicating `node_modules` (252 MB) + `data` (69 MB) into a new copy-on-write layer. `docker-compose.yml` also builds a second `1.1 GB` image tag for `migrate`.

## Actual Behavior

- Build step `#19`: **`69.4 s`**.
- Disk breakdown inside `ripe-api`: `node_modules` `252 MB`, `data` `69 MB`, `dist` `3.1 MB`, `drizzle` `60 KB`.
- Final images: `ripe-api:latest` = **`1.1 GB`**, `ripe-migrate:latest` = **`1.1 GB`**.

## Expected Behavior

- Fast image builds with minimal layer duplication and a single shared API image tag.

## Suggested Fix

1. Use `COPY --chown=node:node` in `server/Dockerfile`.
2. Replace `chown -R node:node /app/server` with `chown node:node /app/server/data/photos`.
3. Reuse `ripe-api` for the `migrate` service in `docker-compose.yml` (override `command`).

## Impact

Slower CI/local builds (~69 s wasted per rebuild) and ~300+ MB extra image size/pull time per image.

---
Back to [TRACKER.md](./TRACKER.md)