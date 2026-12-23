# ISSUE-0118: Barcode 404 misses are never cached (319–3,110 ms per miss)

| Field | Value |
| --- | --- |
| **ID** | `ISSUE-0118` |
| **Status** | `open` |
| **Priority** | **P1** |
| **Persona** | Users scanning unknown/unlisted barcodes |
| **Area** | `server/src/services/foods.ts` |
| **Found** | 2026-12-23 (Real Docker `ripe-api` baseline benchmark) |

## Summary

`lookupBarcode()` (`server/src/services/foods.ts:521-535`) passes `(hit) => hit !== null` to `coalesceLookup`, so barcode `404` misses are never cached and trigger a live OpenFoodFacts HTTP request on every retry.

## Actual Behavior

Repeating `GET /v1/foods/barcode/8901058852422?locale=en-IN` 5 times sequentially:
- First miss: **`1,274.7 ms`** (earlier run: **`3,110.0 ms`**)
- Subsequent misses: **`319.3 ms` p50**, **`509.8 ms` avg**, all returning `404`.

## Expected Behavior

- Unknown barcodes are negatively cached with a short TTL so repeat scans return `404` in `<10 ms` without outbound HTTP calls.

## Suggested Fix

Cache a typed `{ notFound: true }` sentinel in Valkey for 1–6 hours when OpenFoodFacts returns no product.

## Impact

Slow barcode scans and unnecessary outbound traffic/rate-limit risk against OpenFoodFacts.

---
Back to [TRACKER.md](./TRACKER.md)