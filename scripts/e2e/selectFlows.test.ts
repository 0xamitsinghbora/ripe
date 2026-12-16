import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, test } from "node:test";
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
    assert.equal(result.needsBootstrapOnboard, false);
  });

  test("selects only meal-plan generate flows (plus bootstrap onboard) when CookingPicker changes", () => {
    const result = selectFlowsForChanges(["components/mealPlan/CookingPicker.tsx"], REPO_ROOT);
    assert.equal(result.mode, "targeted");
    assert.equal(result.needsBootstrapOnboard, true);
    assert.ok(result.impactedRoutes.includes("app/app/(mealPlan)/generate.tsx"));
    assert.deepEqual(result.flows, ["21-mealplan-generate-cooking", "22-mealplan-generate-finish"]);
  });

  test("selects only theme flow when settings/theme.tsx changes", () => {
    const result = selectFlowsForChanges(["app/app/(settings)/theme.tsx"], REPO_ROOT);
    assert.equal(result.mode, "targeted");
    assert.equal(result.needsBootstrapOnboard, true);
    assert.deepEqual(result.flows, ["43-settings-theme"]);
  });

  test("includes prerequisite dependencies when shopping.tsx changes", () => {
    const result = selectFlowsForChanges(["app/app/(mealPlan)/shopping.tsx"], REPO_ROOT);
    assert.equal(result.mode, "targeted");
    assert.equal(result.needsBootstrapOnboard, true);
    assert.deepEqual(result.flows, [
      "21-mealplan-generate-cooking",
      "22-mealplan-generate-finish",
      "24-mealplan-shopping",
    ]);
  });

  test("selects full suite when a shared UI primitive changes", () => {
    const result = selectFlowsForChanges(["components/ui/Button.tsx"], REPO_ROOT);
    assert.equal(result.mode, "full");
    assert.equal(result.flows.length, FLOW_MANIFEST.length);
    assert.equal(result.needsBootstrapOnboard, false);
  });

  test("selects full suite when a shared Maestro subflow changes", () => {
    const result = selectFlowsForChanges([".maestro/subflows/open-link.yaml"], REPO_ROOT);
    assert.equal(result.mode, "full");
  });

  test("selects full suite when an asset changes", () => {
    const result = selectFlowsForChanges(["assets/images/icon.png"], REPO_ROOT);
    assert.equal(result.mode, "full");
  });
});
