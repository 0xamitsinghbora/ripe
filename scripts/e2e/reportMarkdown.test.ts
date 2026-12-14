import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { formatCombinedReportMarkdown, type DeviceAuditReport } from "./reportMarkdown";

describe("formatCombinedReportMarkdown", () => {
  test("renders device matrix table and Gemini Vision findings", () => {
    const devices: DeviceAuditReport[] = [
      {
        device: "android-compact-360x640",
        platform: "android",
        passed: false,
        screens: [
          {
            screen: "03-onboarding-plan",
            maestroPassed: true,
            layout: {
              passed: false,
              screenWidth: 360,
              screenHeight: 640,
              nodeCount: 12,
              issues: [
                {
                  kind: "offscreen-vertical",
                  severity: "error",
                  message: "CTA button overflows",
                  label: "Get started",
                  bounds: { x: 16, y: 610, width: 328, height: 52 },
                },
              ],
            },
          },
        ],
        redbox: { passed: true, errors: [], warnings: [] },
      },
    ];

    const md = formatCombinedReportMarkdown(devices, {
      status: "completed",
      model: "gemini-2.5-flash",
      batchesProcessed: 1,
      totalBatches: 1,
      findings: [
        {
          device: "android-compact-360x640",
          screen: "03-onboarding-plan",
          severity: "critical",
          issue: "Button clipped",
          recommendation: "Wrap in ScrollView",
        },
      ],
    });

    assert.ok(md.includes("android-compact-360x640"));
    assert.ok(md.includes("offscreen-vertical"));
    assert.ok(md.includes("Button clipped"));
  });
});
