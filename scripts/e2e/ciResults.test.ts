import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { githubAnnotations, toJUnitXml } from "./ciResults";
import type { DeviceAuditReport } from "./reportMarkdown";

const report: DeviceAuditReport = {
  device: "android-standard-pixel7",
  platform: "android",
  passed: false,
  screens: [
    { screen: "10-tab-today", maestroPassed: true },
    { screen: "12-add-manual-meal", maestroPassed: false, maestroError: 'Element "Test Meal" not found\n<at line 3>' },
    { screen: "17-meal-detail", maestroPassed: true, flaky: true },
  ],
  redbox: { passed: false, errors: [{ severity: "error", source: "android-logcat", rule: "Android FATAL EXCEPTION", excerpt: "FATAL EXCEPTION: main" }], warnings: [] },
};

describe("toJUnitXml", () => {
  test("one case per flow plus the crash scan, with escaped failure text", () => {
    const xml = toJUnitXml(report);
    assert.match(xml, /tests="4" failures="2"/);
    assert.match(xml, /name="12-add-manual-meal"><failure message="Maestro failed: Element &quot;Test Meal&quot; not found"/);
    assert.match(xml, /&lt;at line 3&gt;/);
    assert.match(xml, /name="17-meal-detail"><system-out>Flaky/);
    assert.match(xml, /name="crash-log-scan"><failure/);
  });
});

describe("githubAnnotations", () => {
  test("errors point at the flow file; flaky flows are warnings; newlines are encoded", () => {
    const lines = githubAnnotations(report);
    assert.equal(lines.length, 3);
    assert.ok(lines[0].startsWith("::error file=.maestro/audit/12-add-manual-meal.yaml,title=E2E 12-add-manual-meal on android-standard-pixel7::"));
    assert.ok(lines[0].includes("%0A"));
    assert.ok(!lines[0].includes("\n"));
    assert.ok(lines[1].startsWith("::warning file=.maestro/audit/17-meal-detail.yaml"));
    assert.ok(lines[2].startsWith("::error title=Crash on android-standard-pixel7::"));
  });
});
