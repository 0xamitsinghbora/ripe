import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { buildIosCompositeFlowYaml, splitIosCompositeFailure } from "./iosComposite";

describe("buildIosCompositeFlowYaml", () => {
  test("chains screen subflows with checkpoint callbacks", () => {
    const yaml = buildIosCompositeFlowYaml({
      checkpointScriptPath: "/tmp/session/checkpoint.js",
      port: 43210,
      flows: [
        { screen: "10-tab-today", path: "/repo/.maestro/audit/10-tab-today.yaml" },
        { screen: "11-add-tab", path: "/repo/.maestro/audit/11-add-tab.yaml" },
      ],
    });

    assert.match(yaml, /^appId: com\.ripe\.app\n---\n/);
    assert.ok(yaml.includes('- runFlow: "/repo/.maestro/audit/10-tab-today.yaml"'));
    assert.ok(yaml.includes('NAME: "10-tab-today"'));
    assert.ok(yaml.includes('NAME: "11-add-tab"'));
    assert.ok(yaml.includes('PORT: "43210"'));
  });
});

describe("splitIosCompositeFailure", () => {
  const screens = ["01-onboarding-welcome", "02-onboarding-basics", "03-onboarding-goal"];

  test("names the first uncaptured flow and keeps the rest for a new session", () => {
    assert.deepEqual(splitIosCompositeFailure(screens, 1), {
      failed: "02-onboarding-basics",
      remaining: ["03-onboarding-goal"],
    });
  });

  test("a failure in the last flow leaves nothing to run", () => {
    assert.deepEqual(splitIosCompositeFailure(screens, 2), { failed: "03-onboarding-goal", remaining: [] });
  });

  test("all flows captured means no failed flow", () => {
    assert.deepEqual(splitIosCompositeFailure(screens, 3), { failed: null, remaining: [] });
  });
});
