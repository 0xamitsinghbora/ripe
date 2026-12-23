# ISSUE-0113: High per-worker RSS (`~291–541 MB`) from 49.7 MB recipe JSON and in-memory 12 MB photo uploads

| Field | Value |
| --- | --- |
| **ID** | `ISSUE-0113` |
| **Status** | `open` |
| **Priority** | **P1** |
| **Persona** | Production operators / photo-logging users |
| **Area** | `server/src/plans/recipes/recipeLibrary.ts`, `server/src/app.ts`, `server/src/services/photos.ts` |
| **Found** | 2026-12-23 (Live HTTP stress test on single Node v26.15.0 worker) |

## Summary

Each Node API worker starts at `~291 MB` RSS (growing to `~427–541 MB` under load) because it parses the entire `49.7 MB` `india-recipes.json` (`20,595` recipes) into in-memory JS objects per process. In addition, `POST /v1/analyze/photo` allows up to `12 MB` (`MAX_PHOTO_BYTES`, `server/src/services/photos.ts:11`) buffered completely in Node RAM (`await photo.arrayBuffer()`) per concurrent upload.

## Steps to Reproduce

1. Boot server with `server/data/` loaded and record RSS after each asset.
2. Send `200` requests (`c=100`) of a `200 KB` JPEG to `POST /v1/analyze/photo` with `250 ms` simulated AI latency.

## Actual Behavior

Memory progression measured during stress test:
- Empty process: `rss=187.0 MB`, `heapUsed=72.8 MB`
- After FDC (`13,692` foods): `rss=206.0 MB`, `heapUsed=67.8 MB`
- After India DB (`1,542` foods): `rss=215.2 MB`, `heapUsed=95.8 MB`
- After recipe library (`20,595` recipes): **`rss=290.8 MB`**, `heapUsed=177.0 MB`
- After semantic index build: **`rss=332.9 MB`**, `heapUsed=217.3 MB`
- Under `200 KB` photo uploads (`c=100`): **`rss=541.1 MB`**, `ext=89.8 MB` (`152.4 RPS`)

With larger real smartphone photos (e.g., `5–10 MB`), `50` simultaneous multipart uploads to `/v1/analyze/photo` (or `/v1/analyze/menu`) can spike RSS by an extra `500 MB–1 GB+` per worker (and `2×` briefly during base64 encoding for Gemini in `server/src/ai/gemini.ts:141`).

## Expected Behavior

- Predictable, compact worker footprint that fits safely in `512 MB–1 GB` containers even during concurrent photo upload spikes.

## Suggested Fix

1. Move clients to resize/compress photos on-device before upload (e.g., max `1280px` / `< 500 KB` JPEG) and lower `MAX_PHOTO_BYTES` accordingly (or keep `12 MB` only on direct S3 presigned uploads via `/v1/photos/presign`).
2. Add a concurrency semaphore / bulkhead on photo-processing routes so memory stays bounded during bursts.
3. For the recipe library, consider lazy/compressed storage (e.g., keeping gzipped chunks or serving prebuilt recipes from Postgres/Valkey/CDN rather than hydrating all `20,595` JS objects into every worker heap).

## Impact

Increases hosting cost (minimum `1 GB+` RAM per replica recommended today) and risks OOM kills during concurrent large photo upload bursts.

---
Back to [TRACKER.md](./TRACKER.md)
