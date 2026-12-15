import assert from "node:assert/strict";
import { describe, test } from "node:test";
import {
  buildIosCompositeFlowYaml,
  resolveIosCompositeFailure,
} from "./iosComposite";

describe("buildIosCompositeFlowYaml", () => {
  test("chains bootstrap and screen subflows with checkpoint callbacks", () => {
    const yaml = buildIosCompositeFlowYaml({
      bootstrapFlowPath: "/repo/.maestro/bootstrap/onboard.yaml",
      checkpointScriptPath: "/tmp/session/checkpoint.js",
      port: 43210,
      flows: [
        { screen: "10-tab-today", path: "/repo/.maestro/audit/10-tab-today.yaml" },
        { screen: "11-add-tab", path: "/repo/.maestro/audit/11-add-tab.yaml" },
      ],
    });

    assert.match(yaml, /^appId: com\.ripe\.app\n---\n/);
    assert.ok(yaml.includes('- runFlow: "/repo/.maestro/bootstrap/onboard.yaml"'));
    assert.ok(yaml.includes('KIND: "bootstrap"'));
    assert.ok(yaml.includes('- runFlow: "/repo/.maestro/audit/10-tab-today.yaml"'));
    assert.ok(yaml.includes('NAME: "10-tab-today"'));
    assert.ok(yaml.includes('PORT: "43210"'));
  });
});

describe("resolveIosCompositeFailure", () => {
  test("attributes failure to bootstrap before bootstrap callback fires", () => {
    assert.equal(
      resolveIosCompositeFailure({
        needsBootstrap: true,
        bootstrapDone: false,
        flowScreens: ["10-tab-today"],
        capturedScreensCount: 0,
      }),
      "00-bootstrap-onboard",
    );
  });

  test("maps failure to the next uncaptured flow screen", () => {
    assert.equal(
      resolveIosCompositeFailure({
        needsBootstrap: false,
        bootstrapDone: false,
        flowScreens: ["01-onboarding-welcome", "02-onboarding-basics", "03-onboarding-goal"],
        capturedScreensCount: 1,
      }),
      "02-onboarding-basics",
    );
  });
});
