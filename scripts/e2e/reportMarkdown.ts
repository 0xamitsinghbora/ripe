import type { GeminiVisionReport } from "./geminiVisionCheck";
import type { LayoutCheckResult } from "./layoutCheck";
import type { RedboxCheckResult } from "./redboxCheck";

export type ScreenAuditEntry = {
  screen: string;
  maestroPassed: boolean;
  maestroError?: string;
  /** Failed, then passed on the one retry: worth fixing, but not a failure. */
  flaky?: boolean;
  /** Screen recording of the failed attempt, relative to the device's output dir. */
  videoPath?: string;
  screenshotPath?: string;
  hierarchyPath?: string;
  layout?: LayoutCheckResult;
};

export type DeviceAuditReport = {
  device: string;
  platform: "android" | "ios";
  passed: boolean;
  screens: ScreenAuditEntry[];
  redbox: RedboxCheckResult;
};

/** Format a single device's Maestro + layout + RedBox results as Markdown. */
export function formatDeviceReportMarkdown(report: DeviceAuditReport): string {
  const layoutErrors = report.screens.reduce(
    (sum, s) => sum + (s.layout?.issues.filter((i) => i.severity === "error").length ?? 0),
    0,
  );
  const layoutWarns = report.screens.reduce(
    (sum, s) => sum + (s.layout?.issues.filter((i) => i.severity === "warn").length ?? 0),
    0,
  );
  const maestroFails = report.screens.filter((s) => !s.maestroPassed).length;
  const flaky = report.screens.filter((s) => s.flaky).map((s) => s.screen);
  const statusIcon = report.passed ? "PASS" : "FAIL";

  const lines: string[] = [
    `### ${report.device} (${report.platform}) — ${statusIcon}`,
    "",
    `- Maestro flows failed: **${maestroFails}** / ${report.screens.length}`,
    `- Layout tree errors: **${layoutErrors}** (warnings: ${layoutWarns})`,
    `- RedBox / crash errors: **${report.redbox.errors.length}** (warnings: ${report.redbox.warnings.length})`,
    ...(flaky.length > 0 ? [`- Flaky (passed on retry): ${flaky.join(", ")}`] : []),
    "",
  ];

  for (const s of report.screens) {
    if (!s.maestroPassed) {
      const video = s.videoPath ? ` (video: \`${s.videoPath}\`)` : "";
      lines.push(`- **${s.screen}** Maestro failed${video}: ${s.maestroError ?? "unknown error"}`);
    }
    for (const issue of s.layout?.issues ?? []) {
      lines.push(`- [${issue.severity.toUpperCase()}] **${s.screen}** (${issue.kind}): ${issue.message}`);
    }
  }

  for (const err of report.redbox.errors) {
    lines.push(`- [REDBOX] ${err.rule} (${err.source}): \`${err.excerpt}\``);
  }

  return lines.join("\n");
}

/** Combine all matrix device reports + Gemini Flash Vision QA into one PR summary. */
export function formatCombinedReportMarkdown(
  devices: DeviceAuditReport[],
  aiReport: GeminiVisionReport,
): string {
  const totalFailedDevices = devices.filter((d) => !d.passed).length;
  const lines: string[] = [
    "## Mobile E2E & UI Matrix Report",
    "",
    `Devices audited: **${devices.length}** | Failed: **${totalFailedDevices}**`,
    "",
    "| Device | Platform | Status | Maestro | Layout Errors | Layout Warns | RedBox / Crash |",
    "|---|---|---|---|---|---|---|",
  ];

  for (const d of devices) {
    const maestroFails = d.screens.filter((s) => !s.maestroPassed).length;
    const layoutErrors = d.screens.reduce(
      (sum, s) => sum + (s.layout?.issues.filter((i) => i.severity === "error").length ?? 0),
      0,
    );
    const layoutWarns = d.screens.reduce(
      (sum, s) => sum + (s.layout?.issues.filter((i) => i.severity === "warn").length ?? 0),
      0,
    );
    lines.push(
      `| ${d.device} | ${d.platform} | ${d.passed ? "PASS" : "FAIL"} | ${d.screens.length - maestroFails}/${d.screens.length} | ${layoutErrors} | ${layoutWarns} | ${d.redbox.errors.length} |`,
    );
  }

  for (const d of devices) {
    const hasDetails =
      !d.passed ||
      d.screens.some((s) => s.flaky) ||
      d.screens.some((s) => (s.layout?.issues.length ?? 0) > 0) ||
      d.redbox.errors.length > 0;
    if (hasDetails) {
      lines.push("", formatDeviceReportMarkdown(d));
    }
  }

  lines.push("", "### Gemini Flash Vision Audit", "");
  lines.push(
    `Status: **${aiReport.status}** | Model: \`${aiReport.model}\` | Batches: ${aiReport.batchesProcessed}/${aiReport.totalBatches}`,
  );
  if (aiReport.skippedReason) {
    lines.push(`Note: ${aiReport.skippedReason}`);
  }
  if (aiReport.findings.length === 0 && aiReport.status === "completed") {
    lines.push("No user-visible UI defects detected by Gemini Flash.");
  } else if (aiReport.findings.length > 0) {
    lines.push("", "| Severity | Device | Screen | Issue | Recommendation |", "|---|---|---|---|---|");
    for (const f of aiReport.findings) {
      lines.push(
        `| ${f.severity} | ${f.device} | ${f.screen} | ${escapePipe(f.issue)} | ${escapePipe(f.recommendation)} |`,
      );
    }
  }

  return lines.join("\n");
}

function escapePipe(text: string): string {
  return text.replaceAll("|", "\\|").replaceAll(/\r?\n/g, " ");
}
