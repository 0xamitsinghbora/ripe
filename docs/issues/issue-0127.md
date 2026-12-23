# ISSUE-0127: Single-core saturation on `POST /v1/analyze/text` (222 RPS cap) & mixed traffic (p99 11.6 s)

| Field | Value |
| --- | --- |
| **ID** | `ISSUE-0127` |
| **Status** | `open` |
| **Priority** | **P2** |
| **Persona** | All users under concurrent traffic spikes |
| **Area** | `server/src/services/foods.ts`, `server/src/index.ts`, `docker-compose.yml` |
| **Found** | 2026-12-23 (Real Docker `ripe-api` stress ramp & 30 s soak) |

## Summary

On a 16-core host, the single Node.js `ripe-api` worker pins **1 core at `100.44% CPU`**, capping deterministic `POST /v1/analyze/text` (`allowModel: false`) at **~222 RPS** with severe tail latency under load.

## Actual Behavior

**`POST /v1/analyze/text` (`allowModel: false`) ramp:**
- `c=1`: `172.2 RPS`, p50 `4.7 ms`, p95 `10.4 ms`
- `c=10`: `215.2 RPS`, p50 `45.0 ms`, p95 `57.8 ms`
- `c=25`: `214.6 RPS`, p50 `113.9 ms`, p95 `130.4 ms`, max `1,295.5 ms`
- `c=50`: `222.2 RPS`, p50 `212.2 ms`, **p99 `1,042.3 ms`**, max `4,508.8 ms`
- `c=100`: `221.7 RPS`, p50 `296.3 ms`, **p99 `8,353.1 ms`**, max `8,432.0 ms`

**Mixed realistic traffic** (30% health, 20% providers, 15% billing, 15% analyze/text, 12% swap, 8% label):
- `c=20`: `71.6 RPS`, p50 `103 ms`, **p95 `1,088 ms`**
- `c=60`: `87.4 RPS`, p50 `130 ms`, **p99 `10,647 ms`**
- `c=120`: `91.2 RPS`, p50 **`1,045 ms`**, **p99 `11,602 ms`**

**Container memory (`ripe-api`):** `189.1 MiB` idle → **`515.7 MiB` peak** → stabilized at `394.5–412.2 MiB` during 30 s soak (`c=40` mixed, no runaway leak).

## Expected Behavior

- Multi-core scaling beyond 222 RPS and bounded p99 latency under concurrent traffic.

## Suggested Fix

1. Run multiple `ripe-api` replicas (or Node workers) behind a load balancer.
2. Cache hot normalized `analyze/text` results in Valkey / bounded LRU.
3. Combine with `ISSUE-0109` (worker pool for meal solver) and `ISSUE-0117` (disable verbose logger).

## Impact

Multi-second tail latency spikes even for zero-LLM deterministic text logging once a single core saturates.

---
Back to [TRACKER.md](./TRACKER.md)