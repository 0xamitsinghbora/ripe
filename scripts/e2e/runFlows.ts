import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { isVphoneReachable } from "./vphoneClient";
import { runVphoneFlow } from "./vphoneFlowRunner";

/**
 * Runs audit flows by id against the connected device:
 *   npm run e2e:flow -- 17-meal-detail 18-meal-fix          (Android / Maestro)
 *   npm run e2e:flow:ios -- 01-onboarding-welcome           (iOS / vphone-windows)
 * For screenshots and layout/crash checks too, use `e2e:audit:android` or `e2e:audit:ios`.
 */
async function main() {
  const argv = process.argv.slice(2);
  const useIos = argv.includes("--ios") || argv.includes("--vphone");
  const flowsDir = path.resolve(".maestro/audit");
  const ids = argv.filter((a) => !a.startsWith("--"));
  const available = fs
    .readdirSync(flowsDir)
    .filter((f) => f.endsWith(".yaml"))
    .map((f) => f.replace(/\.yaml$/, ""));

  if (ids.length === 0) {
    console.error(`Usage: npm run e2e:flow [--ios] -- <flow id>...\nFlows:\n  ${available.join("\n  ")}`);
    process.exit(2);
  }
  const unknown = ids.filter((id) => !available.includes(id));
  if (unknown.length > 0) {
    console.error(`Unknown flow(s): ${unknown.join(", ")}. Run without arguments to list them.`);
    process.exit(2);
  }

  const files = ids.map((id) => path.join(flowsDir, `${id}.yaml`));
  if (useIos && process.platform !== "darwin") {
    if (!(await isVphoneReachable())) {
      console.error("vphone-windows is not reachable on 127.0.0.1:4456.");
      process.exit(1);
    }
    let failed = 0;
    for (const file of files) {
      const name = path.basename(file, ".yaml");
      console.log(`[e2e:ios] Running ${name} on vphone-windows...`);
      const res = await runVphoneFlow(file);
      if (res.ok) {
        console.log(`[e2e:ios] PASS ${name}`);
      } else {
        failed += 1;
        console.error(`[e2e:ios] FAIL ${name}: ${res.error ?? "unknown error"}`);
      }
    }
    process.exit(failed === 0 ? 0 : 1);
  }

  const res = spawnSync("maestro", ["test", ...files], {
    stdio: "inherit",
    shell: process.platform === "win32",
  });
  process.exit(res.status ?? 1);
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
