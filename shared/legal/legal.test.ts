import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { LEGAL_PAGES, legalBlocks, legalPageOf } from "./index";
import { parseMarkdown, parseSpans } from "./markdown";

describe("parseSpans", () => {
  it("reads bold, links and email addresses", () => {
    assert.deepEqual(parseSpans("See **this**, the [Terms](/terms) or a.b@example.com."), [
      { text: "See " },
      { text: "this", bold: true },
      { text: ", the " },
      { text: "Terms", href: "/terms" },
      { text: " or " },
      { text: "a.b@example.com", href: "mailto:a.b@example.com" },
      { text: "." },
    ]);
  });

  it("handles plain and empty text", () => {
    assert.deepEqual(parseSpans("Plain"), [{ text: "Plain" }]);
    assert.deepEqual(parseSpans(""), []);
  });
});

describe("parseMarkdown", () => {
  it("reads headings, lists, tables and paragraphs", () => {
    const blocks = parseMarkdown("# T\n\n## Delete your account\n\n- a\n- b\n\n1. c\n\n| H | I |\n| --- | --- |\n| x | y |\n\n**Q**\nA");
    assert.deepEqual(
      blocks.map((b) => b.kind),
      ["heading", "heading", "list", "list", "table", "paragraph", "paragraph"],
    );
    assert.equal(blocks[1].kind === "heading" && blocks[1].id, "delete-your-account");
    assert.equal(blocks[2].kind === "list" && blocks[2].ordered, false);
    assert.equal(blocks[3].kind === "list" && blocks[3].ordered, true);
    assert.deepEqual(blocks[4].kind === "table" && blocks[4].rows, [[[{ text: "x" }], [{ text: "y" }]]]);
  });
});

describe("the pages", () => {
  for (const page of LEGAL_PAGES) {
    it(`${page} has no gaps or raw Markdown left`, () => {
      const text = JSON.stringify(legalBlocks(page));
      assert.ok(text.length > 1000);
      assert.doesNotMatch(text, /\[[A-Z]|\*\*|undefined|\.md\b/);
    });

    it(`${page} links only to pages that exist, or email`, () => {
      const hrefs = [...JSON.stringify(legalBlocks(page)).matchAll(/"href":"([^"]+)"/g)].map((m) => m[1]);
      for (const href of hrefs) assert.ok(href.startsWith("mailto:") || legalPageOf(href) !== null, href);
    });
  }

  it("help says how to delete an account, which Google Play links to", () => {
    assert.ok(legalBlocks("help").some((b) => b.kind === "heading" && b.id === "delete-your-account"));
  });
});
