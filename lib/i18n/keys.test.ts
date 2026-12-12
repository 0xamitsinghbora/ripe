import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import en from "./translations/en.json";
import hi from "./translations/hi.json";

const ROOT = path.join(import.meta.dirname, "..", "..");
const DIRS = ["app", "components", "context", "lib"];

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) return name === "node_modules" ? [] : sourceFiles(full);
    return /\.tsx?$/.test(name) && !name.endsWith(".test.ts") ? [full] : [];
  });
}

/** A key the app can show: a string, or plurals (`{ one, other }`, or `key_one` and `key_other`). */
function exists(key: string): boolean {
  const parts = key.split(".");
  const leaf = parts.pop()!;
  let node: unknown = en;
  for (const part of parts) {
    if (typeof node !== "object" || node === null || !(part in node)) return false;
    node = (node as Record<string, unknown>)[part];
  }
  if (typeof node !== "object" || node === null) return false;
  const obj = node as Record<string, unknown>;
  const value = obj[leaf];
  const isPlural = typeof value === "object" && value !== null && typeof (value as { other?: unknown }).other === "string";
  return typeof value === "string" || isPlural || typeof obj[`${leaf}_other`] === "string";
}

// `TranslationKey` allows any string (for keys built at runtime), so a typo in
// a literal key compiles and shows raw on screen. This catches those.
void test("every literal t(\"…\") key is in en.json", () => {
  const missing: string[] = [];
  for (const dir of DIRS) {
    for (const file of sourceFiles(path.join(ROOT, dir))) {
      const text = readFileSync(file, "utf8");
      for (const match of text.matchAll(/(?<![\w.])t\(\s*(["'])([A-Za-z0-9_.]+)\1/g)) {
        const key = match[2];
        // `t("allergy." + name)`: built at runtime, so only the prefix is literal.
        if (key.endsWith(".")) continue;
        if (!exists(key)) missing.push(`${path.relative(ROOT, file)}: ${key}`);
      }
    }
  }
  assert.deepEqual(missing, []);
});

/** Every leaf key path: "dietPlan.consistency.title". */
function leafKeys(node: object, prefix = ""): string[] {
  return Object.entries(node).flatMap(([key, value]: [string, unknown]) =>
    typeof value === "object" && value !== null ? leafKeys(value, `${prefix}${key}.`) : [`${prefix}${key}`],
  );
}

// India first: a key missing from hi.json shows English on a Hindi phone (ISS-005).
void test("hi.json has every key en.json has", () => {
  const hindi = new Set(leafKeys(hi));
  assert.deepEqual(leafKeys(en).filter((key) => !hindi.has(key)), []);
});
