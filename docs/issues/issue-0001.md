# ISSUE-0001: vphone E2E runner sends `{ x, y }` objects instead of `[x, y]` pairs to `input.swipe`

- **Severity:** Medium
- **Persona & Day:** Male & Female Users — Day 1 (E2E Tooling)
- **Status:** open

## Steps to Reproduce
1. Run any flow using `swipe` or `scrollUntilVisible` against `vphone-windows`.
2. Observe `vphoned` rejecting the RPC call.

## Expected vs. Actual Behavior
- **Expected:** `input.swipe` accepts start/end points and scrolls the screen.
- **Actual:** `vphoned` returns HTTP 400: `{"error":{"code":"invalid_param","message":"from and to must be [x, y] pairs"}}`.

## Evidence
- Observed live during Persona A `You` tab scroll audit (`qa_walk.py` hit the exact same contract error).
- `scripts/e2e/vphoneFlowRunner.ts` passes `{ from: { x, y }, to: { x, y } }` to `vphoneRpc("input.swipe", ...)`.

## Suspected Root Cause
`parseSwipeCoords` / `parsePoint` returned `{ x, y }` objects instead of `[number, number]` tuples expected by `vphoned`.
