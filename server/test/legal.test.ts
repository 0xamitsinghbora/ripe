import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { Hono } from "hono";
import { registerLegalRoutes } from "../src/routes/legal";

const app = new Hono();
registerLegalRoutes(app);

describe("legal pages", () => {
  for (const [path, title] of [
    ["/privacy", "Privacy Policy"],
    ["/terms", "Terms of Use"],
    ["/help", "Help"],
  ]) {
    it(`serves ${path}`, async () => {
      const res = await app.request(path);
      assert.equal(res.status, 200);
      assert.match(res.headers.get("content-type") ?? "", /text\/html/);
      const body = await res.text();
      assert.ok(body.includes(`<h1>${title}</h1>`));
      assert.doesNotMatch(body, /\*\*|undefined/);
    });
  }

  it("has the account-deletion section the store listing links to", async () => {
    assert.match(await (await app.request("/help")).text(), /<h2 id="delete-your-account">/);
  });
});
