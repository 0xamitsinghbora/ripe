import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { convertVphoneTreeToMaestroTree, extractVphoneElements, type VphoneElement } from "./vphoneClient";
import { matchVphoneElement, substituteFlowEnv } from "./vphoneFlowRunner";

describe("vphoneClient tree conversion", () => {
  it("converts flat ui.tree elements into MaestroTreeNode JSON", () => {
    const raw = {
      count: 2,
      elements: [
        {
          label: "Good morning",
          identifier: "",
          role: "text",
          value: "",
          frame: { x: 20, y: 103, width: 390, height: 36 },
          clickable: false,
          enabled: true,
          visible: 1,
          x: 21,
          y: 104,
        },
        {
          label: "Ask coach",
          identifier: "btn-coach",
          role: "button",
          value: "",
          frame: { x: 288, y: 67, width: 122, height: 36 },
          clickable: true,
          enabled: true,
          visible: 1,
          x: 349,
          y: 85,
        },
      ],
    };

    const tree = convertVphoneTreeToMaestroTree(raw, { width: 430, height: 932 });
    assert.ok(tree);
    assert.equal(tree.attributes.bounds, "[0,0][430,932]");
    assert.equal(tree.children.length, 2);
    assert.equal(tree.children[0].attributes.text, "Good morning");
    assert.equal(tree.children[0].attributes.bounds, "[20,103][410,139]");
    assert.equal(tree.children[1].attributes["resource-id"], "btn-coach");
    assert.equal(tree.children[1].attributes.clickable, "true");
  });

  it("flattens nested ui.tree roots recursively", () => {
    const raw = {
      roots: [
        {
          label: "",
          identifier: "screen-home",
          role: "view",
          frame: { x: 0, y: 0, width: 430, height: 932 },
          clickable: false,
          enabled: true,
          visible: true,
          children: [
            {
              label: "Get started",
              identifier: "cta-start",
              role: "button",
              frame: { x: 20, y: 800, width: 390, height: 56 },
              clickable: true,
              enabled: true,
              visible: true,
            },
          ],
        },
      ],
    };

    const flat = extractVphoneElements(raw);
    assert.equal(flat.length, 2);
    assert.equal(flat[1].identifier, "cta-start");
  });
});

describe("vphoneFlowRunner helpers", () => {
  const sample: VphoneElement[] = [
    {
      label: "Good morning",
      identifier: "",
      role: "text",
      value: "",
      frame: { x: 20, y: 100, width: 200, height: 32 },
      clickable: false,
      enabled: true,
      visible: true,
      x: 120,
      y: 116,
    },
    {
      label: "Ask coach",
      identifier: "btn-coach",
      role: "button",
      value: "",
      frame: { x: 288, y: 67, width: 122, height: 36 },
      clickable: true,
      enabled: true,
      visible: true,
      x: 349,
      y: 85,
    },
    {
      label: "Hidden label",
      identifier: "hidden",
      role: "text",
      value: "",
      frame: { x: 0, y: 0, width: 10, height: 10 },
      clickable: false,
      enabled: true,
      visible: false,
      x: 5,
      y: 5,
    },
  ];

  it("substitutes ${VAR} env tokens", () => {
    assert.equal(
      substituteFlowEnv("ripe:///e2e/seed?fixtures=${FIXTURES}&to=${TO}", {
        FIXTURES: "meals",
        TO: "/app/today",
      }),
      "ripe:///e2e/seed?fixtures=meals&to=/app/today",
    );
  });

  it("matches visible elements by id and regex text", () => {
    assert.equal(matchVphoneElement(sample, { id: "btn-coach" })?.label, "Ask coach");
    assert.equal(matchVphoneElement(sample, { text: "good\\s+morning" })?.label, "Good morning");
    assert.equal(matchVphoneElement(sample, { id: "hidden" }), null);
  });
});
