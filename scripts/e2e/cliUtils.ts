import fs from "node:fs";
import path from "node:path";

/** Parses `--key value` pairs and boolean `--flag` switches from argv. */
export function parseCliFlags(argv: string[]): {
  values: Map<string, string>;
  flags: Set<string>;
} {
  const values = new Map<string, string>();
  const flags = new Set<string>();
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (!arg.startsWith("--")) continue;
    const next = argv.at(i + 1);
    if (next !== undefined && !next.startsWith("--")) {
      values.set(arg.slice(2), next);
      i += 1;
    } else {
      flags.add(arg.slice(2));
    }
  }
  return { values, flags };
}

/** Recursively finds all files named `filename` under `dir`, sorted by path. */
export function findFilesByName(dir: string, filename: string): string[] {
  if (!fs.existsSync(dir)) return [];
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...findFilesByName(full, filename));
    } else if (entry.name === filename) {
      results.push(full);
    }
  }
  return results.sort();
}

/** Prepends `-s <deviceId>` when targeting a specific ADB device. */
export function adbArgs(deviceId: string | undefined, args: string[]): string[] {
  return deviceId ? ["-s", deviceId, ...args] : args;
}
