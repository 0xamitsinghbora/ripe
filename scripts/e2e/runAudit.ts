import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { FLOW_MANIFEST } from "./flowManifest";
import { checkLayoutTree, parseHierarchyInput, type LayoutCheckResult } from "./layoutCheck";
import { checkRedboxLogs } from "./redboxCheck";
import {
  formatDeviceReportMarkdown,
  type DeviceAuditReport,
  type ScreenAuditEntry,
} from "./reportMarkdown";

type CliArgs = {
  platform: "android" | "ios";
  deviceName: string;
  deviceId?: string;
  flowsDir: string;
  bootstrapFlow: string;
  flows?: string[];
  outDir: string;
  minTouchSize: number;
};

function parseArgs(argv: string[]): CliArgs {
  const map = new Map<string, string>();
  for (let i = 0; i < argv.length; i += 1) {
    const key = argv[i];
    const next = argv.at(i + 1);
    if (key.startsWith("--") && next !== undefined && !next.startsWith("--")) {
      map.set(key.slice(2), next);
      i += 1;
    }
  }

  const platformRaw = map.get("platform") ?? "android";
  if (platformRaw !== "android" && platformRaw !== "ios") {
    throw new Error(`Invalid --platform "${platformRaw}" (expected android or ios)`);
  }

  const deviceName = map.get("device-name") ?? `${platformRaw}-default`;
  const flowsDir = path.resolve(map.get("flows-dir") ?? ".maestro/audit");
  const bootstrapFlow = path.resolve(map.get("bootstrap") ?? ".maestro/bootstrap/onboard.yaml");
  const flowsRaw = map.get("flows");
  const flows = flowsRaw
    ? flowsRaw
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
    : undefined;
  const outDir = path.resolve(map.get("out") ?? path.join("e2e-artifacts", deviceName));
  const minTouchSize = Number(map.get("min-touch") ?? "40");

  return {
    platform: platformRaw,
    deviceName,
    deviceId: map.get("device-id"),
    flowsDir,
    bootstrapFlow,
    flows,
    outDir,
    minTouchSize: Number.isFinite(minTouchSize) ? minTouchSize : 40,
  };
}

function runCommand(
  cmd: string,
  args: string[],
  env?: NodeJS.ProcessEnv,
): { ok: boolean; stdout: string; stderr: string } {
  const res = spawnSync(cmd, args, {
    encoding: "utf8",
    maxBuffer: 25 * 1024 * 1024,
    ...(env ? { env } : {}),
  });
  return {
    ok: res.status === 0,
    stdout: res.stdout,
    stderr: res.stderr,
  };
}

function adbArgs(deviceId: string | undefined, extra: string[]): string[] {
  return deviceId ? ["-s", deviceId, ...extra] : extra;
}

function maestroArgs(deviceId: string | undefined, extra: string[]): string[] {
  return deviceId ? ["--device", deviceId, ...extra] : extra;
}

const maestroEnv: NodeJS.ProcessEnv = {
  ...process.env,
  MAESTRO_CLI_NO_ANALYTICS: "1",
  MAESTRO_CLI_ANALYSIS_NOTIFICATION_DISABLED: "true",
  MAESTRO_DRIVER_STARTUP_TIMEOUT: process.env.MAESTRO_DRIVER_STARTUP_TIMEOUT ?? "120000",
};

const noReinstallSupported = new Set(["test", "hierarchy"]);

function runMaestro(
  deviceId: string | undefined,
  subcommand: "test" | "hierarchy",
  extraArgs: string[],
  skipDriverReinstall: boolean,
): { ok: boolean; stdout: string; stderr: string } {
  const useNoReinstall = skipDriverReinstall && noReinstallSupported.has(subcommand);
  const args = [subcommand, ...(useNoReinstall ? ["--no-reinstall-driver"] : []), ...extraArgs];
  const res = runCommand("maestro", maestroArgs(deviceId, args), maestroEnv);
  if (
    !res.ok &&
    useNoReinstall &&
    /unknown option|unrecognized option/i.test(`${res.stderr}\n${res.stdout}`)
  ) {
    noReinstallSupported.delete(subcommand);
    return runCommand("maestro", maestroArgs(deviceId, [subcommand, ...extraArgs]), maestroEnv);
  }
  return res;
}

function captureScreenshot(
  platform: "android" | "ios",
  deviceId: string | undefined,
  destPath: string,
): boolean {
  if (platform === "android") {
    const res = spawnSync("adb", adbArgs(deviceId, ["exec-out", "screencap", "-p"]), {
      maxBuffer: 25 * 1024 * 1024,
    });
    if (res.status === 0 && res.stdout.length > 0) {
      fs.writeFileSync(destPath, res.stdout);
      return true;
    }
    return false;
  }

  const target = deviceId ?? "booted";
  const res = runCommand("xcrun", ["simctl", "io", target, "screenshot", destPath]);
  return res.ok && fs.existsSync(destPath);
}

function captureHierarchy(
  platform: "android" | "ios",
  deviceId: string | undefined,
  basePathWithoutExt: string,
  driverReady: boolean,
): { filePath?: string; rawText?: string } {
  const maestroOut = runMaestro(deviceId, "hierarchy", [], driverReady);
  if (maestroOut.ok && maestroOut.stdout.includes("{")) {
    const jsonPath = `${basePathWithoutExt}.json`;
    fs.writeFileSync(jsonPath, maestroOut.stdout, "utf8");
    return { filePath: jsonPath, rawText: maestroOut.stdout };
  }

  if (platform === "android") {
    const dumpPath = `${basePathWithoutExt}.xml`;
    const dumpRes = runCommand("adb", adbArgs(deviceId, ["shell", "uiautomator", "dump", "/sdcard/ripe_ui_dump.xml"]));
    if (dumpRes.ok) {
      const pullRes = runCommand("adb", adbArgs(deviceId, ["pull", "/sdcard/ripe_ui_dump.xml", dumpPath]));
      if (pullRes.ok && fs.existsSync(dumpPath)) {
        return { filePath: dumpPath, rawText: fs.readFileSync(dumpPath, "utf8") };
      }
    }
  }

  return {};
}

function captureDeviceLogs(
  platform: "android" | "ios",
  deviceId: string | undefined,
  logsDir: string,
): { androidLogcat?: string; iosLogs?: string } {
  if (platform === "android") {
    const res = runCommand("adb", adbArgs(deviceId, ["logcat", "-d", "-t", "3000"]));
    const logText = res.stdout || res.stderr;
    fs.writeFileSync(path.join(logsDir, "android-logcat.txt"), logText, "utf8");
    return { androidLogcat: logText };
  }

  const target = deviceId ?? "booted";
  const simLog = runCommand("xcrun", [
    "simctl",
    "spawn",
    target,
    "log",
    "show",
    "--last",
    "15m",
    "--predicate",
    'process == "Ripe"',
  ]);
  const crashDir = path.join(os.homedir(), "Library", "Logs", "DiagnosticReports");
  let crashText = "";
  if (fs.existsSync(crashDir)) {
    const recentCutoff = Date.now() - 20 * 60 * 1000;
    for (const entry of fs.readdirSync(crashDir)) {
      if (!/Ripe/i.test(entry) || !/\.(ips|crash)$/i.test(entry)) continue;
      const full = path.join(crashDir, entry);
      if (fs.statSync(full).mtimeMs >= recentCutoff) {
        crashText += `\n--- ${entry} ---\n${fs.readFileSync(full, "utf8")}`;
      }
    }
  }
  const combined = `${simLog.stdout}\n${crashText}`.trim();
  fs.writeFileSync(path.join(logsDir, "ios-log.txt"), combined, "utf8");
  return { iosLogs: combined };
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const screenshotsDir = path.join(args.outDir, "screenshots");
  const hierarchiesDir = path.join(args.outDir, "hierarchies");
  const logsDir = path.join(args.outDir, "logs");
  fs.mkdirSync(screenshotsDir, { recursive: true });
  fs.mkdirSync(hierarchiesDir, { recursive: true });
  fs.mkdirSync(logsDir, { recursive: true });

  if (args.platform === "android") {
    try {
      execFileSync("adb", adbArgs(args.deviceId, ["logcat", "-c"]));
    } catch {
      // Non-fatal if buffer clear is unsupported.
    }
  }

  const allFlowFiles = fs
    .readdirSync(args.flowsDir)
    .filter((file) => file.endsWith(".yaml") || file.endsWith(".yml"))
    .sort();

  const flowFiles = args.flows
    ? allFlowFiles.filter((file) => args.flows?.includes(file.replace(/\.ya?ml$/, "")))
    : allFlowFiles;

  if (flowFiles.length === 0) {
    throw new Error(`No matching Maestro flow files found in ${args.flowsDir}`);
  }

  const manifestById = new Map(FLOW_MANIFEST.map((f) => [f.id, f]));
  const selectedIds = flowFiles.map((f) => f.replace(/\.ya?ml$/, ""));
  const needsBootstrap =
    selectedIds.some((id) => manifestById.get(id)?.requiresOnboarded) &&
    !selectedIds.includes("04-onboarding-plan");

  const screens: ScreenAuditEntry[] = [];
  let driverReady = false;

  if (needsBootstrap && fs.existsSync(args.bootstrapFlow)) {
    console.log(`[e2e] Running bootstrap onboarding before targeted flows on ${args.deviceName}...`);
    const bootRes = runMaestro(args.deviceId, "test", ["--no-ansi", args.bootstrapFlow], false);
    driverReady = true;
    if (!bootRes.ok) {
      screens.push({
        screen: "00-bootstrap-onboard",
        maestroPassed: false,
        maestroError: (bootRes.stderr || bootRes.stdout).trim().slice(-500),
      });
    }
  }

  for (const flowFile of flowFiles) {
    if (screens.some((s) => !s.maestroPassed)) break;
    const screenName = flowFile.replace(/\.ya?ml$/, "");
    const flowPath = path.join(args.flowsDir, flowFile);
    console.log(`[e2e] Running Maestro checkpoint ${screenName} on ${args.deviceName}...`);

    const flowRes = runMaestro(args.deviceId, "test", ["--no-ansi", flowPath], driverReady);
    driverReady = true;
    const screenshotPath = path.join(screenshotsDir, `${screenName}.png`);
    const capturedShot = captureScreenshot(args.platform, args.deviceId, screenshotPath);
    const hierarchy = captureHierarchy(
      args.platform,
      args.deviceId,
      path.join(hierarchiesDir, screenName),
      driverReady,
    );

    let layout: LayoutCheckResult | undefined;
    if (hierarchy.rawText) {
      const tree = parseHierarchyInput(hierarchy.rawText);
      if (tree) {
        layout = checkLayoutTree(tree, { minTouchSize: args.minTouchSize });
      }
    }

    screens.push({
      screen: screenName,
      maestroPassed: flowRes.ok,
      maestroError: flowRes.ok ? undefined : (flowRes.stderr || flowRes.stdout).trim().slice(-500),
      screenshotPath: capturedShot ? path.relative(args.outDir, screenshotPath) : undefined,
      hierarchyPath: hierarchy.filePath ? path.relative(args.outDir, hierarchy.filePath) : undefined,
      layout,
    });

    if (!flowRes.ok) {
      console.error(`[e2e] Checkpoint ${screenName} failed; stopping remaining steps for ${args.deviceName}.`);
      break;
    }
  }

  const logs = captureDeviceLogs(args.platform, args.deviceId, logsDir);
  const redbox = checkRedboxLogs(logs);

  const passed =
    screens.every((s) => s.maestroPassed && (s.layout?.passed ?? true)) && redbox.passed;

  const report: DeviceAuditReport = {
    device: args.deviceName,
    platform: args.platform,
    passed,
    screens,
    redbox,
  };

  const jsonPath = path.join(args.outDir, "audit-report.json");
  const mdPath = path.join(args.outDir, "audit-summary.md");
  fs.writeFileSync(jsonPath, JSON.stringify(report, null, 2), "utf8");
  fs.writeFileSync(mdPath, formatDeviceReportMarkdown(report), "utf8");

  console.log(formatDeviceReportMarkdown(report));

  if (!passed) {
    process.exitCode = 1;
  }
}

main();
