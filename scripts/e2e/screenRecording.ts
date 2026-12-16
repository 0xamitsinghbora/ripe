import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import fs from "node:fs";

/**
 * Screen recordings of e2e runs, kept only when something failed. Android's
 * screenrecord stops by itself after 180 s, so a longer flow keeps its first
 * three minutes.
 */

const DEVICE_VIDEO = "/sdcard/ripe-e2e-flow.mp4";

export type Recording = { stop: (keepAt?: string) => Promise<boolean> };

function adb(deviceId: string | undefined, args: string[]): string[] {
  return deviceId ? ["-s", deviceId, ...args] : args;
}

function waitForExit(child: ChildProcess, timeoutMs: number): Promise<void> {
  return new Promise((resolve) => {
    if (child.exitCode !== null || child.signalCode !== null) {
      resolve();
      return;
    }
    const timer = setTimeout(() => {
      child.kill("SIGKILL");
      resolve();
    }, timeoutMs);
    child.once("close", () => {
      clearTimeout(timer);
      resolve();
    });
  });
}

export function startAndroidRecording(deviceId: string | undefined): Recording {
  spawnSync("adb", adb(deviceId, ["shell", "rm", "-f", DEVICE_VIDEO]));
  const child = spawn("adb", adb(deviceId, ["shell", "screenrecord", "--time-limit", "180", "--bit-rate", "4000000", DEVICE_VIDEO]), {
    stdio: "ignore",
  });
  return {
    async stop(keepAt) {
      // SIGINT lets screenrecord finish the mp4; killing adb would leave it broken.
      spawnSync("adb", adb(deviceId, ["shell", "pkill", "-INT", "screenrecord"]));
      await waitForExit(child, 5000);
      if (!keepAt) return false;
      const pulled = spawnSync("adb", adb(deviceId, ["pull", DEVICE_VIDEO, keepAt]));
      return pulled.status === 0 && fs.existsSync(keepAt);
    },
  };
}

export function startIosRecording(deviceId: string | undefined, filePath: string): Recording {
  const child = spawn("xcrun", ["simctl", "io", deviceId ?? "booted", "recordVideo", "--force", filePath], {
    stdio: "ignore",
  });
  return {
    async stop(keepAt) {
      child.kill("SIGINT");
      await waitForExit(child, 10_000);
      if (!keepAt) {
        fs.rmSync(filePath, { force: true });
        return false;
      }
      if (keepAt !== filePath && fs.existsSync(filePath)) fs.renameSync(filePath, keepAt);
      return fs.existsSync(keepAt);
    },
  };
}
