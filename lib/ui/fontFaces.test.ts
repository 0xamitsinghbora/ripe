import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { FONT_FACES, fontFamilyFor } from "./fontFaces";

describe("fontFamilyFor", () => {
  it("maps weights to the four Jakarta faces", () => {
    assert.equal(fontFamilyFor("text", 400), "PlusJakartaSans_500Medium");
    assert.equal(fontFamilyFor("text", 500), "PlusJakartaSans_500Medium");
    assert.equal(fontFamilyFor("text", 600), "PlusJakartaSans_600SemiBold");
    assert.equal(fontFamilyFor("text", 700), "PlusJakartaSans_700Bold");
    assert.equal(fontFamilyFor("text", 900), "PlusJakartaSans_800ExtraBold");
  });

  it("uses the same family for display and text", () => {
    assert.equal(fontFamilyFor("display", 800, "italic"), fontFamilyFor("text", 800));
  });

  it("only returns faces that are loaded", () => {
    for (const w of [100, 400, 500, 600, 700, 800, 900]) {
      assert.ok((FONT_FACES as readonly string[]).includes(fontFamilyFor("text", w)), String(w));
    }
  });
});
