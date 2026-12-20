import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { chartLayout } from "./chartLayout";
import { chartSummary, type ChartDatum } from "./chartSummary";

const measure = (text: string) => text.length * 6;
const days = (values: (number | null)[]): ChartDatum[] => values.map((value, i) => ({ label: `${i + 1} Nov`, value }));
const layout = (data: ChartDatum[], more: Partial<Parameters<typeof chartLayout>[0]> = {}) =>
  chartLayout({
    data,
    width: 320,
    height: 220,
    scale: 1,
    axisSize: 12,
    wholeNumbers: false,
    formatValue: String,
    measureAxis: measure,
    measureValue: measure,
    measureLabel: measure,
    ...more,
  });

describe("chartLayout", () => {
  it("has nothing to draw without values or room", () => {
    assert.equal(layout(days([null, null])), null);
    assert.equal(layout([]), null);
    assert.equal(layout(days([70]), { width: 0 }), null);
  });
  it("skips missing days but keeps their place", () => {
    const result = layout(days([70, null, 72]), { unit: "kg" });
    assert.ok(result);
    assert.deepEqual(result.points.map((p) => p.i), [0, 2]);
    assert.equal(result.xs[0], result.plotLeft);
    assert.equal(result.xs[1], result.plotRight);
    assert.ok(result.ys[1] < result.ys[0]);
    assert.deepEqual(result.valueText, ["70 kg", "72 kg"]);
  });
  it("makes room for the goal and the band", () => {
    const result = layout(days([70, 71]), { goal: 60, band: { low: 69, high: 72 } });
    assert.ok(result?.goalY !== undefined && result.band);
    assert.ok(result.goalY <= result.plotBottom);
    assert.ok(result.band.h > 0);
  });
  it("never lets two dates touch", () => {
    const result = layout(days(Array.from({ length: 30 }, (_, i) => 70 + i)), { width: 140 });
    assert.ok(result);
    result.xLabels.slice(1).forEach((l, k) => {
      const before = result.xLabels[k];
      assert.ok(l.x >= before.x + before.w);
    });
  });
});

describe("chartSummary", () => {
  it("reads out the range, the latest value and the goal", () => {
    assert.equal(
      chartSummary(days([70, null, 72]), String, "kg", 68),
      "Chart of 2 values, 1 Nov to 3 Nov. Latest 72 kg, lowest 70 kg, highest 72 kg. Goal 68 kg.",
    );
  });
  it("says when it is empty", () => {
    assert.equal(chartSummary([], String, undefined, undefined), "Chart with no data yet");
  });
});
