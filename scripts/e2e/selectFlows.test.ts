import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, test } from "node:test";
import { parseAllDocuments } from "yaml";
import { FLOW_MANIFEST } from "./flowManifest";
import { selectFlowsForChanges } from "./selectFlows";

const REPO_ROOT = path.resolve(process.cwd());

describe("FLOW_MANIFEST", () => {
  test("stays in 1-to-1 sync with .maestro/audit/*.yaml files", () => {
    const auditFiles = fs
      .readdirSync(path.join(REPO_ROOT, ".maestro", "audit"))
      .filter((f) => f.endsWith(".yaml") || f.endsWith(".yml"))
      .map((f) => f.replace(/\.ya?ml$/, ""))
      .sort();
    const manifestIds = FLOW_MANIFEST.map((f) => f.id).sort();
    assert.deepEqual(manifestIds, auditFiles);
  });
});

/**
 * Screens deliberately left out of e2e, with the reason. Keep this short:
 * a screen here gets no layout, crash or screenshot checks.
 */
const ROUTES_WITHOUT_FLOWS: Record<string, string> = {
  "app/index.tsx": "Entry redirect; every flow passes through it and it is a global trigger.",
  "app/app/index.tsx": "Entry redirect; every flow passes through it and it is a global trigger.",
  "app/auth/callback.tsx": "System browser OAuth deep-link callback fallback; no standalone UI flow.",
  "app/e2e/seed.tsx": "Test-only seeding route; every flow starts through it and it is a global trigger.",
  "app/app/(share)/intake.tsx": "OS share-intent intake screen; pending Maestro share-intent flow.",
  "app/app/(workout)/import.tsx": "Shared workout debunk/import screen; pending Maestro workout-import flow.",
  "app/app/(home)/weekly-summary.tsx": "52-week Fitness OS summary screen; pending Maestro audit flow.",
  "app/app/(settings)/health-markers.tsx": "Blood & cardio health markers screen; pending Maestro audit flow.",
};

function listRouteFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...listRouteFiles(full));
    else if (entry.name.endsWith(".tsx") && entry.name !== "_layout.tsx") {
      out.push(path.relative(REPO_ROOT, full).replaceAll("\\", "/"));
    }
  }
  return out;
}

type FlowCommand = Record<string, unknown> | string;

/** The commands of a Maestro flow file (the document after `---`). */
function readFlowCommands(file: string): FlowCommand[] {
  const docs = parseAllDocuments(fs.readFileSync(file, "utf8"));
  const commands: unknown = docs.at(-1)?.toJS();
  return Array.isArray(commands) ? (commands as FlowCommand[]) : [];
}

/** Follows leading `runFlow`s until a real command: what the flow does first. */
function firstRealCommand(file: string, depth = 0): FlowCommand | undefined {
  const first = readFlowCommands(file).at(0);
  if (depth > 5 || first === undefined || typeof first === "string" || !("runFlow" in first)) return first;
  const target = first.runFlow;
  const sub =
    typeof target === "string" ? target : (target as { file?: string } | null)?.file;
  if (!sub) return first;
  return firstRealCommand(path.join(path.dirname(file), sub), depth + 1);
}

describe("flow independence", () => {
  test("every audit flow starts from a clean install, so it can run alone and in any order", () => {
    const dir = path.join(REPO_ROOT, ".maestro", "audit");
    const offenders = fs
      .readdirSync(dir)
      .filter((f) => f.endsWith(".yaml"))
      .filter((f) => {
        const first = firstRealCommand(path.join(dir, f));
        const launch = typeof first === "object" ? (first.launchApp as { clearState?: boolean } | undefined) : undefined;
        return launch?.clearState !== true;
      });
    assert.deepEqual(offenders, [], "start these with subflows/seed.yaml or subflows/onboarding/welcome.yaml");
  });
});

describe("route coverage", () => {
  test("every app route is exercised by a flow or listed as an exception", () => {
    const covered = new Set(FLOW_MANIFEST.flatMap((f) => f.routes));
    const missing = listRouteFiles(path.join(REPO_ROOT, "app"))
      .filter((route) => !covered.has(route) && !(route in ROUTES_WITHOUT_FLOWS))
      .sort();
    assert.deepEqual(missing, [], "add a .maestro/audit flow for these routes, or list them in ROUTES_WITHOUT_FLOWS");
  });

  test("the exception list has no stale or covered entries", () => {
    const covered = new Set(FLOW_MANIFEST.flatMap((f) => f.routes));
    for (const route of Object.keys(ROUTES_WITHOUT_FLOWS)) {
      assert.ok(fs.existsSync(path.join(REPO_ROOT, route)), `${route} no longer exists`);
      assert.ok(!covered.has(route), `${route} is covered now; remove it from the exceptions`);
    }
  });

  test("every manifest route points at a real file", () => {
    for (const flow of FLOW_MANIFEST) {
      for (const route of flow.routes) {
        assert.ok(fs.existsSync(path.join(REPO_ROOT, route)), `${flow.id}: ${route} does not exist`);
      }
    }
  });
});

describe("selectFlowsForChanges", () => {
  test("returns mode 'none' when only docs or server files change", () => {
    const result = selectFlowsForChanges(["docs/WORKFLOW.md", "server/src/app.ts"], REPO_ROOT);
    assert.equal(result.mode, "none");
    assert.deepEqual(result.flows, []);
  });

  test("selects only meal-plan generate flows when CookingPicker changes", () => {
    const result = selectFlowsForChanges(["components/mealPlan/CookingPicker.tsx"], REPO_ROOT);
    assert.equal(result.mode, "targeted");
    assert.ok(result.impactedRoutes.includes("app/app/(mealPlan)/generate.tsx"));
    assert.deepEqual(result.flows, ["21-mealplan-generate-cooking", "22-mealplan-generate-finish"]);
  });

  test("selects only theme flow when settings/theme.tsx changes", () => {
    const result = selectFlowsForChanges(["app/app/(settings)/theme.tsx"], REPO_ROOT);
    assert.equal(result.mode, "targeted");
    assert.deepEqual(result.flows, ["43-settings-theme"]);
  });

  test("selects just the shopping flow when shopping.tsx changes: flows seed their own state", () => {
    const result = selectFlowsForChanges(["app/app/(mealPlan)/shopping.tsx"], REPO_ROOT);
    assert.equal(result.mode, "targeted");
    assert.deepEqual(result.flows, ["24-mealplan-shopping"]);
  });

  test("selects full suite when the seed route changes", () => {
    const result = selectFlowsForChanges(["lib/e2e/applySeed.ts"], REPO_ROOT);
    assert.equal(result.mode, "full");
  });

  test("selects full suite when a shared UI primitive changes", () => {
    const result = selectFlowsForChanges(["components/ui/Button.tsx"], REPO_ROOT);
    assert.equal(result.mode, "full");
    assert.equal(result.flows.length, FLOW_MANIFEST.length);
  });

  test("selects full suite when a shared Maestro subflow changes", () => {
    const result = selectFlowsForChanges([".maestro/subflows/seed.yaml"], REPO_ROOT);
    assert.equal(result.mode, "full");
  });

  test("selects full suite when an asset changes", () => {
    const result = selectFlowsForChanges(["assets/images/icon.png"], REPO_ROOT);
    assert.equal(result.mode, "full");
  });
});
