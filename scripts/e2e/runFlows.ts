import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

/**
 * Runs audit flows by id against the connected device, with Maestro's own
 * output: `npm run e2e:flow -- 17-meal-detail 18-meal-fix`.
 * For screenshots and layout/crash checks too, use `npm run e2e:audit:android`.
 */
const flowsDir = path.resolve(".maestro/audit");
const ids = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const available = fs
  .readdirSync(flowsDir)
  .filter((f) => f.endsWith(".yaml"))
  .map((f) => f.replace(/\.yaml$/, ""));

if (ids.length === 0) {
  console.error(`Usage: npm run e2e:flow -- <flow id>...\nFlows:\n  ${available.join("\n  ")}`);
  process.exit(2);
}
const unknown = ids.filter((id) => !available.includes(id));
if (unknown.length > 0) {
  console.error(`Unknown flow(s): ${unknown.join(", ")}. Run without arguments to list them.`);
  process.exit(2);
}

const files = ids.map((id) => path.join(flowsDir, `${id}.yaml`));
const res = spawnSync("maestro", ["test", ...files], { stdio: "inherit", shell: process.platform === "win32" });
process.exit(res.status ?? 1);
