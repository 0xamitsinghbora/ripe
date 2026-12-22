import { spawn, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import { adbArgs } from "./cliUtils";

/**
 * Records logcat to a file for the whole run. A one-off `logcat -d` at the
 * end only sees what is still in the ring buffer, so early crashes can be
 * lost. adb's connection can drop mid-run, so logcat restarts until stop().
 */
export function startLogcatRecorder(deviceId: string | undefined, filePath: string): { stop: () => Promise<void> } {
  const out = fs.createWriteStream(filePath, { flags: "a" });
  out.on("error", (err) => {
    console.warn(`[e2e] Writing logcat failed: ${err.message}`);
  });
  let stopped = false;
  let child: ChildProcess | undefined;
  let restarts = 0;

  const launch = (resume: boolean) => {
    // On a restart, -T 1 continues from now instead of re-dumping the buffer.
    const args = ["logcat", "-v", "threadtime", ...(resume ? ["-T", "1"] : [])];
    const proc = spawn("adb", adbArgs(deviceId, args), { stdio: ["ignore", "pipe", "pipe"] });
    child = proc;
    // end: false: only stop() closes the file, so a late write can't hit a closed stream.
    proc.stdout.pipe(out, { end: false });
    proc.stderr.pipe(out, { end: false });
    proc.on("error", (err) => {
      console.warn(`[e2e] logcat failed to start: ${err.message}`);
    });
    proc.on("close", () => {
      if (stopped || restarts >= 20) return;
      restarts += 1;
      setTimeout(() => {
        if (!stopped) launch(true);
      }, 1000);
    });
  };
  launch(false);

  return {
    stop: () =>
      new Promise<void>((resolve) => {
        stopped = true;
        const finish = () => {
          out.end(() => {
            resolve();
          });
        };
        const running = child?.exitCode === null && child.signalCode === null ? child : undefined;
        if (!running) {
          finish();
          return;
        }
        running.once("close", finish);
        running.kill();
      }),
  };
}
