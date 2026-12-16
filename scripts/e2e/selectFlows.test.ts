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
