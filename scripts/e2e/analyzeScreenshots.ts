import fs from "node:fs";
import path from "node:path";
import { runGeminiVisionAudit, type ScreenshotInput } from "./geminiVisionCheck";
import { formatCombinedReportMarkdown, type DeviceAuditReport } from "./reportMarkdown";

type AnalyzeArgs = {
  artifactsDir: string;
  outMd: string;
  outJson: string;
  failOnAiCritical: boolean;
  batchSize: number;
  delayMs: number;
};

function parseArgs(argv: string[]): AnalyzeArgs {
  const map = new Map<string, string>();
  const flags = new Set<string>();
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (!arg.startsWith("--")) continue;
    const next = argv.at(i + 1);
    if (next !== undefined && !next.startsWith("--")) {
      map.set(arg.slice(2), next);
      i += 1;
    } else {
      flags.add(arg.slice(2));
    }
  }

  return {
    artifactsDir: path.resolve(map.get("artifacts-dir") ?? "e2e-artifacts"),
    outMd: path.resolve(map.get("out-md") ?? "e2e-summary.md"),
    outJson: path.resolve(map.get("out-json") ?? "e2e-combined-report.json"),
    failOnAiCritical: flags.has("fail-on-ai-critical"),
    batchSize: Number(map.get("batch-size") ?? "4"),
    delayMs: Number(map.get("delay-ms") ?? "4500"),
  };
}

function findFiles(dir: string, filename: string): string[] {
  if (!fs.existsSync(dir)) return [];
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...findFiles(full, filename));
    } else if (entry.name === filename) {
      results.push(full);
    }
  }
  return results.sort();
}

function collectScreenshots(reportFiles: string[], reports: DeviceAuditReport[]): ScreenshotInput[] {
  const inputs: ScreenshotInput[] = [];
  for (let i = 0; i < reportFiles.length; i += 1) {
    const reportPath = reportFiles[i];
    const report = reports[i];
    const baseDir = path.dirname(reportPath);
    for (const screen of report.screens) {
      if (!screen.screenshotPath) continue;
      const fullShot = path.join(baseDir, screen.screenshotPath);
      if (!fs.existsSync(fullShot)) continue;
      inputs.push({
        device: report.device,
        screen: screen.screen,
        mimeType: "image/png",
        base64Data: fs.readFileSync(fullShot).toString("base64"),
      });
    }
  }
  return inputs;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const reportFiles = findFiles(args.artifactsDir, "audit-report.json");
  const reports = reportFiles.map(
    (file) => JSON.parse(fs.readFileSync(file, "utf8")) as DeviceAuditReport,
  );
  const screenshots = collectScreenshots(reportFiles, reports);

  const aiReport = await runGeminiVisionAudit(screenshots, {
    batchSize: Number.isFinite(args.batchSize) ? args.batchSize : 4,
    delayMs: Number.isFinite(args.delayMs) ? args.delayMs : 4500,
  });

  const markdown = formatCombinedReportMarkdown(reports, aiReport);
  fs.mkdirSync(path.dirname(args.outMd), { recursive: true });
  fs.mkdirSync(path.dirname(args.outJson), { recursive: true });
  fs.writeFileSync(args.outMd, markdown, "utf8");
  fs.writeFileSync(args.outJson, JSON.stringify({ devices: reports, ai: aiReport }, null, 2), "utf8");

  console.log(markdown);

  const hasDeterministicFailure = reports.some((r) => !r.passed);
  const hasCriticalAi = args.failOnAiCritical && aiReport.findings.some((f) => f.severity === "critical");
  if (hasDeterministicFailure || hasCriticalAi) {
    process.exitCode = 1;
  }
}

void main();
