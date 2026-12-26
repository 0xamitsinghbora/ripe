import { execFileSync, spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { adbArgs, parseCliFlags } from "./cliUtils";
import { defaultMinTouchSize, parseWmDensity } from "./deviceMetrics";
import {
  buildIosCompositeFlowYaml,
  CHECKPOINT_SCRIPT_JS,
  splitIosCompositeFailure,
} from "./iosComposite";
import {
  checkLayoutTree,
  convertIosViewHierarchyToMaestroTree,
  parseHierarchyInput,
  type LayoutCheckResult,
} from "./layoutCheck";
import { githubAnnotations, toJUnitXml } from "./ciResults";
import { startLogcatRecorder } from "./logcatRecorder";
import { checkRedboxLogs } from "./redboxCheck";
import {
  formatDeviceReportMarkdown,
  type DeviceAuditReport,
  type ScreenAuditEntry,
} from "./reportMarkdown";
import { startAndroidRecording, startIosRecording } from "./screenRecording";
import {
  captureVphoneIosLogs,
  captureVphoneScreenshot,
  convertVphoneTreeToMaestroTree,
  ensureVphoneUnlocked,
  fetchVphoneUiTree,
  getVphoneScreen,
  isVphoneReachable,
} from "./vphoneClient";
import { runVphoneFlow } from "./vphoneFlowRunner";

type CliArgs = {
  platform: "android" | "ios";
  iosDriver: "simctl" | "vphone";
  deviceName: string;
  deviceId?: string;
  flowsDir: string;
  flows?: string[];
  outDir: string;
  /** Minimum touch target in dp (Android) or pt (iOS). */
  minTouchSize: number;
  /** Device pixels per dp; detected on Android, 1 on iOS (hierarchy is in points). */
  pixelRatio: number;
};

function parseArgs(argv: string[]): CliArgs {
  const { values: map } = parseCliFlags(argv);

  const platformRaw = map.get("platform") ?? "android";
  if (platformRaw !== "android" && platformRaw !== "ios") {
    throw new Error(`Invalid --platform "${platformRaw}" (expected android or ios)`);
  }

  const defaultIosDriver: "simctl" | "vphone" = process.platform === "darwin" ? "simctl" : "vphone";
  const iosDriverRaw = map.get("ios-driver") ?? defaultIosDriver;
  if (iosDriverRaw !== "simctl" && iosDriverRaw !== "vphone") {
    throw new Error(`Invalid --ios-driver "${iosDriverRaw}" (expected simctl or vphone)`);
  }

  const deviceName = map.get("device-name") ?? `${platformRaw}-${platformRaw === "ios" && iosDriverRaw === "vphone" ? "vphone" : "default"}`;
  const flowsDir = path.resolve(map.get("flows-dir") ?? ".maestro/audit");
  const flowsRaw = map.get("flows");
  const flows = flowsRaw
    ? flowsRaw
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
    : undefined;
  const outDir = path.resolve(map.get("out") ?? path.join("e2e-artifacts", deviceName));
  const minTouchSize = Number(map.get("min-touch") ?? defaultMinTouchSize(platformRaw));

  return {
    platform: platformRaw,
    iosDriver: iosDriverRaw,
    deviceName,
    deviceId: map.get("device-id"),
    flowsDir,
    flows,
    outDir,
    minTouchSize: Number.isFinite(minTouchSize) ? minTouchSize : defaultMinTouchSize(platformRaw),
    pixelRatio: 1,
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
    ...(process.platform === "win32" && cmd === "maestro" ? { shell: true } : {}),
    ...(env ? { env } : {}),
  });
  return {
    ok: res.status === 0,
    stdout: res.stdout,
    stderr: res.stderr,
  };
}

function runCommandAsync(
  cmd: string,
  args: string[],
  env?: NodeJS.ProcessEnv,
): Promise<{ ok: boolean; stdout: string; stderr: string }> {
  return new Promise((resolve) => {
    const child = spawn(cmd, args, {
      stdio: ["ignore", "pipe", "pipe"],
      ...(env ? { env } : {}),
    });
    const stdoutChunks: string[] = [];
    const stderrChunks: string[] = [];
    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");
    child.stdout.on("data", (chunk: string) => {
      stdoutChunks.push(chunk);
    });
    child.stderr.on("data", (chunk: string) => {
      stderrChunks.push(chunk);
    });
    child.on("error", (err) => {
      resolve({
        ok: false,
        stdout: stdoutChunks.join(""),
        stderr: `${stderrChunks.join("")}\n${err.message}`.trim(),
      });
    });
    child.on("close", (code) => {
      resolve({
        ok: code === 0,
        stdout: stdoutChunks.join(""),
        stderr: stderrChunks.join(""),
      });
    });
  });
}

function maestroArgs(deviceId: string | undefined, extra: string[]): string[] {
  return deviceId ? ["--device", deviceId, ...extra] : extra;
}

const maestroEnv: NodeJS.ProcessEnv = {
  ...process.env,
  MAESTRO_CLI_NO_ANALYTICS: "1",
  MAESTRO_CLI_ANALYSIS_NOTIFICATION_DISABLED: "true",
  MAESTRO_DRIVER_STARTUP_TIMEOUT: process.env.MAESTRO_DRIVER_STARTUP_TIMEOUT ?? "180000",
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

const DEFAULT_IOS_DRIVER_PORT = Number(process.env.MAESTRO_DRIVER_HOST_PORT ?? "22087");

async function captureIosHierarchyFromDriver(
  basePathWithoutExt: string,
  driverPort = DEFAULT_IOS_DRIVER_PORT,
): Promise<{ filePath?: string; rawText?: string }> {
  try {
    const res = await fetch(`http://127.0.0.1:${driverPort}/viewHierarchy`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ appIds: [], excludeKeyboardElements: false }),
      signal: AbortSignal.timeout(30_000),
    });
    if (!res.ok) {
      console.warn(`[e2e] iOS driver /viewHierarchy returned HTTP ${res.status}`);
      return {};
    }
    const raw: unknown = await res.json();
    const converted = convertIosViewHierarchyToMaestroTree(raw);
    if (!converted) {
      console.warn("[e2e] Unable to convert iOS driver /viewHierarchy payload");
      return {};
    }
    const rawText = JSON.stringify(converted, null, 2);
    const jsonPath = `${basePathWithoutExt}.json`;
    fs.writeFileSync(jsonPath, rawText, "utf8");
    return { filePath: jsonPath, rawText };
  } catch (err) {
    console.warn(`[e2e] iOS driver /viewHierarchy request failed: ${(err as Error).message}`);
    return {};
  }
}

function buildScreenAuditEntry(params: {
  screenName: string;
  maestroPassed: boolean;
  maestroError?: string;
  screenshotPath: string;
  capturedShot: boolean;
  hierarchy: { filePath?: string; rawText?: string };
  outDir: string;
  minTouchSize: number;
  pixelRatio: number;
}): ScreenAuditEntry {
  let layout: LayoutCheckResult | undefined;
  if (params.hierarchy.rawText) {
    const tree = parseHierarchyInput(params.hierarchy.rawText);
    if (tree) {
      layout = checkLayoutTree(tree, {
        minTouchSize: params.minTouchSize,
        pixelRatio: params.pixelRatio,
      });
    }
  }

  return {
    screen: params.screenName,
    maestroPassed: params.maestroPassed,
    maestroError: params.maestroError,
    screenshotPath: params.capturedShot
      ? path.relative(params.outDir, params.screenshotPath)
      : undefined,
    hierarchyPath: params.hierarchy.filePath
      ? path.relative(params.outDir, params.hierarchy.filePath)
      : undefined,
    layout,
  };
}

function detectAndroidPixelRatio(deviceId: string | undefined): number {
  const res = runCommand("adb", adbArgs(deviceId, ["shell", "wm", "density"]));
  const ratio = parseWmDensity(res.stdout);
  if (ratio === null) {
    console.warn("[e2e] Could not read display density; measuring touch targets in raw pixels.");
    return 1;
  }
  console.log(`[e2e] Display density ratio ${ratio} (touch targets checked in dp).`);
  return ratio;
}

function captureDeviceLogs(
  platform: "android" | "ios",
  deviceId: string | undefined,
  logsDir: string,
): { androidLogcat?: string; iosLogs?: string } {
  if (platform === "android") {
    const streamed = path.join(logsDir, "android-logcat.txt");
    if (fs.existsSync(streamed) && fs.statSync(streamed).size > 0) {
      return { androidLogcat: fs.readFileSync(streamed, "utf8") };
    }
    const res = runCommand("adb", adbArgs(deviceId, ["logcat", "-d"]));
    const logText = res.stdout || res.stderr;
    fs.writeFileSync(streamed, logText, "utf8");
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

function allocateFreePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.once("error", reject);
    srv.listen(0, "127.0.0.1", () => {
      const addr = srv.address();
      if (!addr || typeof addr === "string") {
        srv.close(() => {
          reject(new Error("Failed to allocate free TCP port"));
        });
        return;
      }
      const { port } = addr;
      srv.close(() => {
        resolve(port);
      });
    });
  });
}

function findXctestRunnerLogTail(dir: string): string {
  if (!fs.existsSync(dir)) return "";
  const stack = [dir];
  while (stack.length > 0) {
    const cur = stack.pop();
    if (!cur) continue;
    for (const entry of fs.readdirSync(cur, { withFileTypes: true })) {
      const full = path.join(cur, entry.name);
      if (entry.isDirectory()) {
        stack.push(full);
      } else if (/^xctest_runner_.*\.log$/i.test(entry.name)) {
        const lines = fs.readFileSync(full, "utf8").trim().split(/\r?\n/);
        return lines.slice(-60).join("\n");
      }
    }
  }
  return "";
}

function formatMaestroError(stderr: string, stdout: string): string {
  const combined = `${stderr}\n${stdout}`.trim();
  if (combined.length <= 2400) return combined;
  return `${combined.slice(0, 800)}\n...\n${combined.slice(-1500)}`;
}

/**
 * Runs the flows in one Maestro session (one driver start). Stops at the
 * first failing flow and returns the flows still to run, for a new session.
 * `driverBroken` means the iOS driver never came up: retrying won't help.
 */
async function runIosCompositeSession(params: {
  args: CliArgs;
  flowFiles: string[];
  screenshotsDir: string;
  hierarchiesDir: string;
  screens: ScreenAuditEntry[];
}): Promise<{ remaining: string[]; driverBroken: boolean }> {
  const { args, flowFiles, screenshotsDir, hierarchiesDir, screens } = params;
  const flowScreens = flowFiles.map((file) => file.replace(/\.ya?ml$/, ""));
  const screensBefore = screens.length;
  let remaining: string[] = [];
  let driverBroken = false;
  const sessionDir = fs.mkdtempSync(path.join(os.tmpdir(), "ripe-maestro-ios-"));
  let driverPort = await allocateFreePort();

  const server = http.createServer((req, res) => {
    void (async () => {
      const parsedUrl = new URL(req.url ?? "/", "http://127.0.0.1");
      if (parsedUrl.pathname !== "/checkpoint") {
        res.writeHead(404).end("Not found");
        return;
      }

      const kind = parsedUrl.searchParams.get("kind");
      const name = parsedUrl.searchParams.get("name") ?? "";

      if (kind === "screen" && name) {
        const screenshotPath = path.join(screenshotsDir, `${name}.png`);
        const capturedShot = captureScreenshot(args.platform, args.deviceId, screenshotPath);
        const hierarchy = await captureIosHierarchyFromDriver(
          path.join(hierarchiesDir, name),
          driverPort,
        );
        screens.push(
          buildScreenAuditEntry({
            screenName: name,
            maestroPassed: true,
            screenshotPath,
            capturedShot,
            hierarchy,
            outDir: args.outDir,
            minTouchSize: args.minTouchSize,
            pixelRatio: args.pixelRatio,
          }),
        );
        console.log(`[e2e] Captured checkpoint ${name} on ${args.deviceName}.`);
        res.writeHead(200, { "Content-Type": "application/json" }).end('{"ok":true}');
        return;
      }

      res.writeHead(400).end("Invalid checkpoint params");
    })().catch((err: unknown) => {
      const message = err instanceof Error ? err.message : String(err);
      console.error(`[e2e] Checkpoint handler error: ${message}`);
      res.writeHead(500).end(message);
    });
  });

  try {
    await new Promise<void>((resolve, reject) => {
      server.once("error", reject);
      server.listen(0, "127.0.0.1", () => {
        resolve();
      });
    });
    const addr = server.address();
    if (!addr || typeof addr === "string") {
      throw new Error("Failed to bind local iOS checkpoint server");
    }

    const checkpointScriptPath = path.join(sessionDir, "checkpoint.js");
    const compositePath = path.join(sessionDir, "composite.yaml");
    fs.writeFileSync(checkpointScriptPath, CHECKPOINT_SCRIPT_JS, "utf8");
    fs.writeFileSync(
      compositePath,
      buildIosCompositeFlowYaml({
        checkpointScriptPath,
        port: addr.port,
        flows: flowFiles.map((file) => ({
          screen: file.replace(/\.ya?ml$/, ""),
          path: path.join(args.flowsDir, file),
        })),
      }),
      "utf8",
    );

    let compositeRes: { ok: boolean; stdout: string; stderr: string } = {
      ok: false,
      stdout: "",
      stderr: "",
    };
    let isDriverStartupTimeout = false;

    for (let attempt = 1; attempt <= 2; attempt += 1) {
      const debugDir = path.join(sessionDir, `debug-${attempt}`);
      fs.mkdirSync(debugDir, { recursive: true });
      console.log(
        `[e2e] Running single-session Maestro iOS audit (${flowFiles.length} checkpoints, attempt ${attempt}/2, driverPort=${driverPort}) on ${args.deviceName}...`,
      );
      compositeRes = await runCommandAsync(
        "maestro",
        maestroArgs(args.deviceId, [
          "test",
          "--driver-host-port",
          String(driverPort),
          "--debug-output",
          debugDir,
          "--no-ansi",
          compositePath,
        ]),
        maestroEnv,
      );

      if (compositeRes.ok) break;

      const xctestTail = findXctestRunnerLogTail(debugDir);
      if (xctestTail) {
        console.error(`[e2e] xctest_runner log tail (attempt ${attempt}):\n${xctestTail}`);
      }

      isDriverStartupTimeout =
        screens.length === screensBefore &&
        /IOSDriverTimeoutException|iOS driver not ready in time|unknown to FrontBoard|FBSOpenApplicationServiceErrorDomain/i.test(
          `${compositeRes.stderr}\n${compositeRes.stdout}`,
        );
      if (!isDriverStartupTimeout || attempt === 2) break;

      console.warn(
        `[e2e] Transient iOS startup failure on attempt 1 for ${args.deviceName}; resetting xcodebuild and retrying...`,
      );
      runCommand("pkill", ["-9", "-f", "xcodebuild"]);
      await new Promise<void>((resolve) => {
        setTimeout(resolve, 5000);
      });
      driverPort = await allocateFreePort();
    }

    if (!compositeRes.ok) {
      const split = splitIosCompositeFailure(flowScreens, screens.length - screensBefore);
      const failedScreen = split.failed;
      remaining = split.remaining.map((screen) => `${screen}.yaml`);
      driverBroken = isDriverStartupTimeout;
      if (failedScreen) {
        const screenshotPath = path.join(screenshotsDir, `${failedScreen}.png`);
        const capturedShot = captureScreenshot(args.platform, args.deviceId, screenshotPath);
        let hierarchy: { filePath?: string; rawText?: string } = {};
        if (!isDriverStartupTimeout) {
          hierarchy = await captureIosHierarchyFromDriver(
            path.join(hierarchiesDir, failedScreen),
            driverPort,
          );
          if (!hierarchy.rawText) {
            hierarchy = captureHierarchy(
              args.platform,
              args.deviceId,
              path.join(hierarchiesDir, failedScreen),
              false,
            );
          }
        }
        screens.push(
          buildScreenAuditEntry({
            screenName: failedScreen,
            maestroPassed: false,
            maestroError: formatMaestroError(compositeRes.stderr, compositeRes.stdout),
            screenshotPath,
            capturedShot,
            hierarchy,
            outDir: args.outDir,
            minTouchSize: args.minTouchSize,
            pixelRatio: args.pixelRatio,
          }),
        );
        console.error(
          `[e2e] Checkpoint ${failedScreen} failed on ${args.deviceName}; ${remaining.length} flow(s) left for a new session.`,
        );
      }
    }
  } finally {
    await new Promise<void>((resolve) => {
      server.close(() => {
        resolve();
      });
    });
    fs.rmSync(sessionDir, { recursive: true, force: true });
  }
  return { remaining, driverBroken };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const screenshotsDir = path.join(args.outDir, "screenshots");
  const hierarchiesDir = path.join(args.outDir, "hierarchies");
  const logsDir = path.join(args.outDir, "logs");
  const videosDir = path.join(args.outDir, "videos");
  fs.mkdirSync(screenshotsDir, { recursive: true });
  fs.mkdirSync(hierarchiesDir, { recursive: true });
  fs.mkdirSync(logsDir, { recursive: true });
  fs.mkdirSync(videosDir, { recursive: true });

  let logcat: { stop: () => Promise<void> } | undefined;
  if (args.platform === "android") {
    try {
      execFileSync("adb", adbArgs(args.deviceId, ["logcat", "-c"]));
    } catch {
      // Non-fatal if buffer clear is unsupported.
    }
    logcat = startLogcatRecorder(args.deviceId, path.join(logsDir, "android-logcat.txt"));
    args.pixelRatio = detectAndroidPixelRatio(args.deviceId);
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

  const screens: ScreenAuditEntry[] = [];

  if (args.platform === "ios" && args.iosDriver === "vphone") {
    if (!(await isVphoneReachable())) {
      throw new Error(
        "vphone-windows is not reachable on 127.0.0.1:4456 (set VPHONE_VSOCK_PORT if using another port).",
      );
    }
    await ensureVphoneUnlocked();
    const screenInfo = await getVphoneScreen();
    console.log(
      `[e2e] Using vphone-windows driver (${screenInfo.width}x${screenInfo.height}pt) for ${args.deviceName}.`,
    );

    for (const flowFile of flowFiles) {
      const screenName = flowFile.replace(/\.ya?ml$/, "");
      const flowPath = path.join(args.flowsDir, flowFile);
      console.log(`[e2e] Running vphone checkpoint ${screenName} on ${args.deviceName}...`);

      let flowRes: { ok: boolean; error?: string } = { ok: false };
      let flaky = false;
      for (let attempt = 1; attempt <= 2; attempt += 1) {
        flowRes = await runVphoneFlow(flowPath, { screenshotsDir });
        if (flowRes.ok) {
          flaky = attempt > 1;
          break;
        }
        if (attempt === 1) {
          console.warn(`[e2e] ${screenName} failed on ${args.deviceName}; retrying once...`);
        }
      }

      await ensureVphoneUnlocked().catch(() => undefined);
      const screenshotPath = path.join(screenshotsDir, `${screenName}.jpg`);
      const capturedShot = await captureVphoneScreenshot(screenshotPath);
      let hierarchy: { filePath?: string; rawText?: string } = {};
      try {
        const rawTree = await fetchVphoneUiTree(true);
        const converted = convertVphoneTreeToMaestroTree(rawTree, screenInfo);
        if (converted) {
          const rawText = JSON.stringify(converted, null, 2);
          const jsonPath = path.join(hierarchiesDir, `${screenName}.json`);
          fs.writeFileSync(jsonPath, rawText, "utf8");
          hierarchy = { filePath: jsonPath, rawText };
        }
      } catch (err) {
        console.warn(`[e2e] vphone ui.tree failed for ${screenName}: ${(err as Error).message}`);
      }

      screens.push(
        buildScreenAuditEntry({
          screenName,
          maestroPassed: flowRes.ok,
          maestroError: flowRes.error,
          screenshotPath,
          capturedShot,
          hierarchy,
          outDir: args.outDir,
          minTouchSize: args.minTouchSize,
          pixelRatio: 1,
        }),
      );
      if (flaky) screens[screens.length - 1].flaky = true;
      if (!flowRes.ok) {
        console.error(`[e2e] Checkpoint ${screenName} failed on ${args.deviceName}; continuing.`);
      }
    }
  } else if (args.platform === "ios") {
    // Flows are independent, so a failure only ends its session: the rest
    // run in a fresh one. A failed flow gets one retry at the start of that
    // fresh session (the simulator driver sometimes hangs); a pass on the
    // retry is reported as flaky, not failed.
    let pending = flowFiles;
    let sessionNo = 0;
    const retried = new Set<string>();
    while (pending.length > 0) {
      sessionNo += 1;
      const before = screens.length;
      const videoPath = path.join(videosDir, `session-${sessionNo}.mp4`);
      const recording = startIosRecording(args.deviceId, videoPath);
      const session = await runIosCompositeSession({
        args,
        flowFiles: pending,
        screenshotsDir,
        hierarchiesDir,
        screens,
      });
      for (const s of screens.slice(before)) {
        if (s.maestroPassed && retried.has(s.screen)) s.flaky = true;
      }
      const retry = session.driverBroken
        ? []
        : screens.slice(before).filter((s) => !s.maestroPassed && !retried.has(s.screen));
      for (const s of retry) {
        retried.add(s.screen);
        screens.splice(screens.indexOf(s), 1);
        console.warn(`[e2e] ${s.screen} failed on ${args.deviceName}; retrying it in a new session.`);
      }
      const failedHere = screens.slice(before).filter((s) => !s.maestroPassed);
      const keptVideo = await recording.stop(failedHere.length > 0 ? videoPath : undefined);
      if (keptVideo) {
        for (const s of failedHere) s.videoPath = path.relative(args.outDir, videoPath);
      }
      if (session.driverBroken && session.remaining.length > 0) {
        console.error(`[e2e] iOS driver never started on ${args.deviceName}; skipping ${session.remaining.length} flow(s).`);
        for (const file of session.remaining) {
          screens.push({
            screen: file.replace(/\.ya?ml$/, ""),
            maestroPassed: false,
            maestroError: "Not run: the iOS driver did not start.",
          });
        }
        break;
      }
      pending = [...retry.map((s) => `${s.screen}.yaml`), ...session.remaining];
    }
  } else {
    let driverReady = false;

    for (const flowFile of flowFiles) {
      const screenName = flowFile.replace(/\.ya?ml$/, "");
      const flowPath = path.join(args.flowsDir, flowFile);
      console.log(`[e2e] Running Maestro checkpoint ${screenName} on ${args.deviceName}...`);

      // One retry: a pass on the second try is reported as flaky, not failed.
      let flowRes = { ok: false, stdout: "", stderr: "" };
      let flaky = false;
      let videoPath: string | undefined;
      for (let attempt = 1; attempt <= 2; attempt += 1) {
        const recording = startAndroidRecording(args.deviceId);
        flowRes = runMaestro(args.deviceId, "test", ["--no-ansi", flowPath], driverReady);
        driverReady = true;
        const keepAt = flowRes.ok ? undefined : path.join(videosDir, `${screenName}-attempt${attempt}.mp4`);
        if (await recording.stop(keepAt)) videoPath = keepAt;
        if (flowRes.ok) {
          flaky = attempt > 1;
          break;
        }
        if (attempt === 1) console.warn(`[e2e] ${screenName} failed on ${args.deviceName}; retrying once...`);
      }
      const screenshotPath = path.join(screenshotsDir, `${screenName}.png`);
      const capturedShot = captureScreenshot(args.platform, args.deviceId, screenshotPath);
      const hierarchy = captureHierarchy(
        args.platform,
        args.deviceId,
        path.join(hierarchiesDir, screenName),
        driverReady,
      );

      screens.push(
        buildScreenAuditEntry({
          screenName,
          maestroPassed: flowRes.ok,
          maestroError: flowRes.ok ? undefined : formatMaestroError(flowRes.stderr, flowRes.stdout),
          screenshotPath,
          capturedShot,
          hierarchy,
          outDir: args.outDir,
          minTouchSize: args.minTouchSize,
          pixelRatio: args.pixelRatio,
        }),
      );
      const entry = screens[screens.length - 1];
      if (flaky) entry.flaky = true;
      if (videoPath) entry.videoPath = path.relative(args.outDir, videoPath);

      if (!flowRes.ok) {
        // Flows seed their own state, so the next one still means something.
        console.error(`[e2e] Checkpoint ${screenName} failed on ${args.deviceName}; continuing.`);
      }
    }
  }

  if (logcat) await logcat.stop();
  const logs =
    args.platform === "ios" && args.iosDriver === "vphone"
      ? await captureVphoneIosLogs(logsDir)
      : captureDeviceLogs(args.platform, args.deviceId, logsDir);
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
  fs.writeFileSync(path.join(args.outDir, "junit.xml"), toJUnitXml(report), "utf8");

  console.log(formatDeviceReportMarkdown(report));
  // In GitHub Actions these lines become annotations on the run and the PR.
  for (const line of githubAnnotations(report)) console.log(line);

  if (!passed) {
    process.exitCode = 1;
  }
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
