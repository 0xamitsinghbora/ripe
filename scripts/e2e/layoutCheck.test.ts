import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { checkLayoutTree, parseHierarchyInput, type UiNode } from "./layoutCheck";

function node(overrides: Partial<UiNode> = {}): UiNode {
  return {
    text: "",
    accessibilityText: "",
    resourceId: "",
    className: "android.view.ViewGroup",
    bounds: { x: 0, y: 0, width: 360, height: 640 },
    clickable: false,
    scrollable: false,
    visible: true,
    enabled: true,
    children: [],
    ...overrides,
  };
}

describe("parseHierarchyInput", () => {
  test("parses Maestro JSON with object bounds and string bounds", () => {
    const json = JSON.stringify({
      attributes: { bounds: { x: 0, y: 0, width: 390, height: 844 } },
      children: [
        {
          attributes: {
            text: "Get started",
            clickable: true,
            bounds: "[16,760][374,812]",
          },
          children: [],
        },
      ],
    });
    const tree = parseHierarchyInput(json);
    assert.ok(tree);
    assert.equal(tree.bounds?.width, 390);
    assert.equal(tree.children[0]?.text, "Get started");
    assert.deepEqual(tree.children[0]?.bounds, { x: 16, y: 760, width: 358, height: 52 });
  });

  test("parses Android uiautomator XML dump", () => {
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<hierarchy rotation="0">
  <node index="0" text="" class="android.widget.FrameLayout" bounds="[0,0][360,640]">
    <node index="0" text="Next &amp; Continue" clickable="true" class="android.widget.Button" bounds="[16,570][344,622]" />
  </node>
</hierarchy>`;
    const tree = parseHierarchyInput(xml);
    assert.ok(tree);
    assert.equal(tree.children[0]?.text, "Next & Continue");
    assert.equal(tree.children[0]?.clickable, true);
  });
});

describe("checkLayoutTree", () => {
  test("passes a clean layout within viewport bounds", () => {
    const tree = node({
      bounds: { x: 0, y: 0, width: 360, height: 640 },
      children: [
        node({
          text: "Your plan is ready",
          className: "android.widget.TextView",
          bounds: { x: 16, y: 64, width: 328, height: 32 },
        }),
        node({
          text: "Get started",
          clickable: true,
          className: "android.widget.Button",
          bounds: { x: 16, y: 560, width: 328, height: 52 },
        }),
      ],
    });

    const result = checkLayoutTree(tree);
    assert.equal(result.passed, true);
    assert.equal(result.issues.length, 0);
  });

  test("flags fixed off-screen vertical CTA on small screen", () => {
    const tree = node({
      bounds: { x: 0, y: 0, width: 360, height: 640 },
      children: [
        node({
          text: "Get started",
          clickable: true,
          bounds: { x: 16, y: 610, width: 328, height: 56 },
        }),
      ],
    });

    const result = checkLayoutTree(tree);
    assert.equal(result.passed, false);
    assert.equal(result.issues[0]?.kind, "offscreen-vertical");
  });

  test("allows vertical overflow inside a ScrollView while still catching horizontal clipping", () => {
    const tree = node({
      bounds: { x: 0, y: 0, width: 360, height: 640 },
      children: [
        node({
          scrollable: true,
          className: "android.widget.ScrollView",
          bounds: { x: 0, y: 0, width: 360, height: 640 },
          children: [
            node({
              text: "Below the fold item",
              bounds: { x: 16, y: 780, width: 328, height: 40 },
            }),
            node({
              text: "Too wide card",
              bounds: { x: 16, y: 120, width: 370, height: 40 },
            }),
          ],
        }),
      ],
    });

    const result = checkLayoutTree(tree);
    assert.equal(result.passed, false);
    assert.deepEqual(
      result.issues.map((i) => i.kind),
      ["offscreen-horizontal"],
    );
  });

  test("flags overlapping sibling labels, zero-size elements, and ErrorFallback", () => {
    const tree = node({
      bounds: { x: 0, y: 0, width: 360, height: 640 },
      children: [
        node({
          text: "Protein 140g",
          bounds: { x: 16, y: 100, width: 140, height: 24 },
        }),
        node({
          text: "Carbs 210g",
          bounds: { x: 120, y: 104, width: 140, height: 24 },
        }),
        node({
          text: "Collapsed",
          bounds: { x: 16, y: 200, width: 0, height: 24 },
        }),
        node({
          text: "Something went wrong",
          bounds: { x: 16, y: 300, width: 300, height: 32 },
        }),
      ],
    });

    const result = checkLayoutTree(tree);
    assert.equal(result.passed, false);
    const kinds = result.issues.map((i) => i.kind);
    assert.ok(kinds.includes("overlap"));
    assert.ok(kinds.includes("zero-size"));
    assert.ok(kinds.includes("error-ui-text"));
  });

  test("flags truncated text and small touch targets as warnings", () => {
    const tree = node({
      bounds: { x: 0, y: 0, width: 360, height: 640 },
      children: [
        node({
          text: "Daily protein target is...",
          bounds: { x: 16, y: 100, width: 200, height: 24 },
        }),
        node({
          accessibilityText: "Tiny icon button",
          clickable: true,
          bounds: { x: 300, y: 100, width: 24, height: 24 },
        }),
      ],
    });

    const result = checkLayoutTree(tree);
    assert.equal(result.passed, true);
    assert.deepEqual(
      result.issues.map((i) => i.kind),
      ["truncated-text", "small-touch-target"],
    );
  });
});
