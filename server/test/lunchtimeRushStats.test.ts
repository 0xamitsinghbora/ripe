import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { parseArgs, percentile, summarizeLatencies } from "../scripts/load-test/lunchtimeRush";

describe("lunchtimeRush load-test helpers", () => {
  test("computes nearest-rank percentiles and error totals accurately", () => {
    assert.equal(percentile([], 95), 0);
    assert.equal(percentile([10, 20, 30, 40, 50], 50), 30);
    assert.equal(percentile([10, 20, 30, 40, 50], 95), 50);

    const summary = summarizeLatencies("GET /health", [
      { ms: 12.3, status: 200, ok: true },
      { ms: 48.7, status: 200, ok: true },
      { ms: 199.1, status: 503, ok: false },
      { ms: 20.0, status: 429, ok: true },
    ]);
    assert.equal(summary.count, 4);
    assert.equal(summary.errors, 1);
    assert.equal(summary.p50Ms, 20);
    assert.equal(summary.maxMs, 199.1);
    assert.deepEqual(summary.statusCounts, { 200: 2, 429: 1, 503: 1 });
  });

  test("parses CLI flags and bounds concurrency safely", () => {
    const parsed = parseArgs(["--url", "http://127.0.0.1:9000/", "--concurrency", "80", "--requests", "400", "--p95-budget-ms", "120"]);
    assert.equal(parsed.baseUrl, "http://127.0.0.1:9000");
    assert.equal(parsed.concurrency, 80);
    assert.equal(parsed.totalRequests, 400);
    assert.equal(parsed.p95BudgetMs, 120);
  });
});
