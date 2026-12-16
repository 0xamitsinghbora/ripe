import fs from "node:fs";
import path from "node:path";
import type { DeviceAuditReport } from "./reportMarkdown";
import {
  classifyDiff,
  comparePngs,
  DEFAULT_MAX_DIFF_RATIO,
  formatVisualDiffMarkdown,
  type VisualDiffResult,
} from "./visualDiff";

/**
 * compare: diff each device's screenshots against .maestro/baselines/<device>/.
 *   Only devices with a baseline folder are compared. Report-only unless
 *   --fail-on-diff is given.
 * promote: copy screenshots of passing flows into the baselines (after a
 *   reviewed, intended UI change). Defaults to one device to keep the repo small.
 */

type Args = { command: string; values: Map<string, string>; flags: Set<string> };

function parseArgs(argv: string[]): Args {
  const values = new Map<string, string>();
  const flags = new Set<string>();
  const [command = "", ...rest] = argv;
  for (let i = 0; i < rest.length; i += 1) {
    const arg = rest[i];
    if (!arg.startsWith("--")) continue;
    const next = rest.at(i + 1);
    if (next !== undefined && !next.startsWith("--")) {
      values.set(arg.slice(2), next);
      i += 1;
    } else {
      flags.add(arg.slice(2));
    }
  }
  return { command, values, flags };
}

function findReports(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return findReports(full);
    return entry.name === "audit-report.json" ? [full] : [];
  });
}

function loadReports(artifactsDir: string): { report: DeviceAuditReport; dir: string }[] {
  return findReports(artifactsDir).map((file) => ({
    report: JSON.parse(fs.readFileSync(file, "utf8")) as DeviceAuditReport,
    dir: path.dirname(file),
  }));
}

function compare(args: Args): number {
  const artifactsDir = path.resolve(args.values.get("artifacts-dir") ?? "e2e-artifacts");
  const baselinesDir = path.resolve(args.values.get("baselines") ?? ".maestro/baselines");
  const maxRatio = Number(args.values.get("max-ratio") ?? DEFAULT_MAX_DIFF_RATIO);
  const blocking = args.flags.has("fail-on-diff");
  const results: VisualDiffResult[] = [];

  for (const { report, dir } of loadReports(artifactsDir)) {
    const deviceBaselines = path.join(baselinesDir, report.device);
    if (!fs.existsSync(deviceBaselines)) continue;
    for (const screen of report.screens) {
      if (!screen.screenshotPath) continue;
      const actualPath = path.join(dir, screen.screenshotPath);
      const baselinePath = path.join(deviceBaselines, `${screen.screen}.png`);
      if (!fs.existsSync(actualPath)) continue;
      if (!fs.existsSync(baselinePath)) {
        results.push({ device: report.device, screen: screen.screen, status: "new" });
        continue;
      }
      const comparison = comparePngs(fs.readFileSync(baselinePath), fs.readFileSync(actualPath));
      const status = classifyDiff(comparison, maxRatio);
      let diffPath: string | undefined;
      if (status === "changed" && comparison.diffPng) {
        const out = path.join(dir, "diffs", `${screen.screen}.png`);
        fs.mkdirSync(path.dirname(out), { recursive: true });
        fs.writeFileSync(out, comparison.diffPng);
        diffPath = path.relative(artifactsDir, out).replaceAll("\\", "/");
      }
      results.push({ device: report.device, screen: screen.screen, status, ratio: comparison.ratio, diffPath });
    }
  }

  const md =
    results.length === 0
      ? "### Screenshot comparison\n\nNo baselines yet for these devices (see docs/WORKFLOW.md, \"Screenshot baselines\")."
      : formatVisualDiffMarkdown(results, blocking);
  const outMd = args.values.get("out-md");
  if (outMd) fs.writeFileSync(outMd, `${md}\n`, "utf8");
  console.log(md);
  const changed = results.some((r) => r.status === "changed" || r.status === "size-changed");
  return blocking && changed ? 1 : 0;
}

function promote(args: Args): number {
  const artifactsDir = path.resolve(args.values.get("artifacts-dir") ?? "e2e-artifacts");
  const baselinesDir = path.resolve(args.values.get("baselines") ?? ".maestro/baselines");
  const devices = new Set((args.values.get("devices") ?? "android-standard-pixel7").split(",").map((d) => d.trim()));
  let copied = 0;
  for (const { report, dir } of loadReports(artifactsDir)) {
    if (!devices.has(report.device)) continue;
    for (const screen of report.screens) {
      // Only screens that passed: a baseline of a broken screen would bless the bug.
      if (!screen.screenshotPath || !screen.maestroPassed || screen.layout?.passed === false) continue;
      const from = path.join(dir, screen.screenshotPath);
      if (!fs.existsSync(from)) continue;
      const to = path.join(baselinesDir, report.device, `${screen.screen}.png`);
      fs.mkdirSync(path.dirname(to), { recursive: true });
      fs.copyFileSync(from, to);
      copied += 1;
    }
  }
  console.log(`Copied ${copied} screenshot(s) into ${path.relative(process.cwd(), baselinesDir)}. Review them before committing.`);
  return copied > 0 ? 0 : 1;
}

const args = parseArgs(process.argv.slice(2));
if (args.command === "compare") process.exitCode = compare(args);
else if (args.command === "promote") process.exitCode = promote(args);
else {
  console.error("Usage: visualDiffCli.ts compare|promote [--artifacts-dir dir] [--baselines dir] ...");
  process.exitCode = 2;
}
