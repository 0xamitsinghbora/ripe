import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { FLOW_MANIFEST, GLOBAL_TRIGGER_PREFIXES, type FlowDefinition } from "./flowManifest";

export type FlowSelectionMode = "full" | "targeted" | "none";

export type FlowSelectionResult = {
  mode: FlowSelectionMode;
  reason: string;
  changedFiles: string[];
  impactedRoutes: string[];
  needsBootstrapOnboard: boolean;
  flows: string[];
};

const SOURCE_ROOTS = ["app", "components", "context", "lib", "config", "shared"];
const RESOLVE_EXTENSIONS = [".ts", ".tsx", "/index.ts", "/index.tsx"];

function normalizeRepoPath(filePath: string): string {
  return filePath.replaceAll("\\", "/").replace(/^\.\//, "");
}

function collectSourceFiles(repoRoot: string): string[] {
  const out: string[] = [];
  const walk = (dir: string) => {
    if (!fs.existsSync(dir)) return;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if ((entry.name.endsWith(".ts") || entry.name.endsWith(".tsx")) && !entry.name.endsWith(".test.ts")) {
        out.push(normalizeRepoPath(path.relative(repoRoot, full)));
      }
    }
  };
  for (const root of SOURCE_ROOTS) {
    walk(path.join(repoRoot, root));
  }
  return out;
}

function extractImportSpecifiers(sourceText: string): string[] {
  const specifiers: string[] = [];
  const pattern = /(?:from\s+|import\s*\(|require\s*\()\s*["']([^"']+)["']/g;
  for (const match of sourceText.matchAll(pattern)) {
    specifiers.push(match[1]);
  }
  return specifiers;
}

function resolveImportPath(
  fromFile: string,
  specifier: string,
  existingFiles: Set<string>,
): string | null {
  let candidateBase: string;
  if (specifier.startsWith("@/")) {
    candidateBase = specifier.slice(2);
  } else if (specifier.startsWith(".")) {
    candidateBase = normalizeRepoPath(path.posix.join(path.posix.dirname(fromFile), specifier));
  } else {
    return null;
  }

  if (existingFiles.has(candidateBase)) return candidateBase;
  for (const ext of RESOLVE_EXTENSIONS) {
    const withExt = `${candidateBase}${ext}`;
    if (existingFiles.has(withExt)) return withExt;
  }
  return null;
}

/** Build a map from imported file -> list of files that directly import it. */
export function buildReverseImportGraph(repoRoot: string): Map<string, Set<string>> {
  const files = collectSourceFiles(repoRoot);
  const fileSet = new Set(files);
  const reverse = new Map<string, Set<string>>();

  for (const file of files) {
    const content = fs.readFileSync(path.join(repoRoot, file), "utf8");
    for (const spec of extractImportSpecifiers(content)) {
      const target = resolveImportPath(file, spec, fileSet);
      if (!target) continue;
      let importers = reverse.get(target);
      if (!importers) {
        importers = new Set<string>();
        reverse.set(target, importers);
      }
      importers.add(file);
    }
  }

  return reverse;
}

function findImpactedRoutes(
  changedFiles: string[],
  reverseGraph: Map<string, Set<string>>,
): string[] {
  const visited = new Set<string>();
  const queue = [...changedFiles];
  const routes = new Set<string>();

  while (queue.length > 0) {
    const current = queue.shift();
    if (!current || visited.has(current)) continue;
    visited.add(current);

    if (current.startsWith("app/") && current.endsWith(".tsx")) {
      routes.add(current);
    }

    const importers = reverseGraph.get(current);
    if (importers) {
      for (const importer of importers) {
        if (!visited.has(importer)) queue.push(importer);
      }
    }
  }

  return [...routes].sort();
}

function expandWithDependencies(selectedIds: Set<string>, manifest: FlowDefinition[]): string[] {
  const byId = new Map(manifest.map((f) => [f.id, f]));
  const expanded = new Set<string>();

  const add = (id: string) => {
    if (expanded.has(id)) return;
    const def = byId.get(id);
    if (!def) return;
    for (const dep of def.dependsOn) add(dep);
    expanded.add(id);
  };

  for (const id of selectedIds) add(id);
  return manifest.map((f) => f.id).filter((id) => expanded.has(id));
}

function isGlobalFile(file: string): boolean {
  return GLOBAL_TRIGGER_PREFIXES.some((prefix) =>
    prefix.endsWith("/") ? file.startsWith(prefix) : file === prefix,
  );
}

/**
 * Determine which Maestro audit flows must run for a set of changed repo paths.
 * Returns `mode: "none"` when no UI/app routes are affected (e.g. `server/` or `docs/`).
 */
export function selectFlowsForChanges(
  rawChangedFiles: string[],
  repoRoot: string,
  manifest: FlowDefinition[] = FLOW_MANIFEST,
): FlowSelectionResult {
  const changedFiles = [...new Set(rawChangedFiles.map(normalizeRepoPath).filter(Boolean))].sort();

  if (changedFiles.length === 0) {
    return {
      mode: "full",
      reason: "No changed file filter supplied; running full E2E matrix.",
      changedFiles,
      impactedRoutes: [],
      needsBootstrapOnboard: false,
      flows: manifest.map((f) => f.id),
    };
  }

  const globalHit = changedFiles.find(isGlobalFile);
  if (globalHit) {
    return {
      mode: "full",
      reason: `Shared/global file changed (${globalHit}); running full E2E matrix.`,
      changedFiles,
      impactedRoutes: [],
      needsBootstrapOnboard: false,
      flows: manifest.map((f) => f.id),
    };
  }

  const selectedIds = new Set<string>();

  for (const file of changedFiles) {
    if (file === ".maestro/bootstrap/onboard.yaml") {
      return {
        mode: "full",
        reason: "Bootstrap onboarding flow changed; running full E2E matrix.",
        changedFiles,
        impactedRoutes: [],
        needsBootstrapOnboard: false,
        flows: manifest.map((f) => f.id),
      };
    }
    const auditMatch = /^\.maestro\/audit\/(.+)\.ya?ml$/.exec(file);
    if (auditMatch) {
      selectedIds.add(auditMatch[1]);
    }
  }

  const reverseGraph = buildReverseImportGraph(repoRoot);
  const impactedRoutes = findImpactedRoutes(changedFiles, reverseGraph);

  for (const route of impactedRoutes) {
    for (const flow of manifest) {
      if (flow.routes.includes(route)) {
        selectedIds.add(flow.id);
      }
    }
  }

  if (selectedIds.size === 0) {
    return {
      mode: "none",
      reason: "Changed files do not impact any mobile UI routes.",
      changedFiles,
      impactedRoutes,
      needsBootstrapOnboard: false,
      flows: [],
    };
  }

  const flows = expandWithDependencies(selectedIds, manifest);
  const byId = new Map(manifest.map((f) => [f.id, f]));
  const runsPostOnboarding = flows.some((id) => byId.get(id)?.requiresOnboarded);
  const alreadyCompletesOnboarding = flows.includes("04-onboarding-plan");

  return {
    mode: "targeted",
    reason: `Selected ${flows.length} impacted flow(s) from ${impactedRoutes.length} route(s).`,
    changedFiles,
    impactedRoutes,
    needsBootstrapOnboard: runsPostOnboarding && !alreadyCompletesOnboarding,
    flows,
  };
}

function getGitChangedFiles(baseRef: string, repoRoot: string): string[] {
  const out = execFileSync("git", ["diff", "--name-only", `${baseRef}...HEAD`], {
    cwd: repoRoot,
    encoding: "utf8",
  });
  return out.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
}

function main() {
  const argv = process.argv.slice(2);
  const changedFiles: string[] = [];
  let baseRef: string | undefined;
  let jsonOut = false;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    const next = argv.at(i + 1);
    if (arg === "--changed-file" && next !== undefined) {
      changedFiles.push(next);
      i += 1;
    } else if (arg === "--changed-files" && next !== undefined) {
      changedFiles.push(...next.split(/[\s,]+/).filter(Boolean));
      i += 1;
    } else if (arg === "--base" && next !== undefined) {
      baseRef = next;
      i += 1;
    } else if (arg === "--json") {
      jsonOut = true;
    }
  }

  const repoRoot = process.cwd();
  const files = baseRef ? getGitChangedFiles(baseRef, repoRoot) : changedFiles;
  const result = selectFlowsForChanges(files, repoRoot);

  if (jsonOut) {
    console.log(JSON.stringify(result));
  } else {
    console.log(`Mode: ${result.mode} (${result.reason})`);
    console.log(`Impacted routes: ${result.impactedRoutes.join(", ") || "(none / all)"}`);
    console.log(`Bootstrap onboard needed: ${result.needsBootstrapOnboard}`);
    console.log(`Flows: ${result.flows.join(", ") || "(none)"}`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main();
}
