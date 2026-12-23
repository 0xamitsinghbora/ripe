import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { parseTrustedProxy, resolveClientIp } from "../src/clientIp";
import { loadEnv } from "../src/env";

describe("parseTrustedProxy", () => {
  test("reads each form", () => {
    assert.equal(parseTrustedProxy(""), "none");
    assert.equal(parseTrustedProxy("none"), "none");
    assert.equal(parseTrustedProxy("0"), "none");
    assert.equal(parseTrustedProxy(" Cloudflare "), "cloudflare");
    assert.equal(parseTrustedProxy("2"), 2);
  });
  test("rejects anything else", () => {
    for (const bad of ["true", "-1", "1.5", "11", "all"]) assert.equal(parseTrustedProxy(bad), null, bad);
  });
  test("env refuses a bad value instead of guessing", () => {
    const dbUrl = "postgres://ripe:ripe@localhost:5432/ripe";
    assert.throws(() => loadEnv({ NODE_ENV: "test", DATABASE_URL: dbUrl, TRUSTED_PROXY: "yes" }), /TRUSTED_PROXY/);
    assert.equal(loadEnv({ NODE_ENV: "test", DATABASE_URL: dbUrl }).TRUSTED_PROXY, "none");
  });
});

describe("resolveClientIp", () => {
  const spoofed = { forwardedFor: "1.2.3.4", cfConnectingIp: "5.6.7.8" };

  test("none: headers are ignored, the socket counts", () => {
    assert.equal(resolveClientIp({ trust: "none", socketIp: "203.0.113.9", ...spoofed }), "203.0.113.9");
    assert.equal(resolveClientIp({ trust: "none", ...spoofed }), "unknown");
  });

  test("socket addresses are normalized", () => {
    assert.equal(resolveClientIp({ trust: "none", socketIp: "::ffff:203.0.113.9" }), "203.0.113.9");
    assert.equal(resolveClientIp({ trust: "none", socketIp: "2001:DB8::1" }), "2001:db8::1");
  });

  test("cloudflare: CF-Connecting-IP, never X-Forwarded-For", () => {
    assert.equal(resolveClientIp({ trust: "cloudflare", socketIp: "172.68.0.1", ...spoofed }), "5.6.7.8");
    assert.equal(
      resolveClientIp({ trust: "cloudflare", socketIp: "172.68.0.1", forwardedFor: "1.2.3.4" }),
      "172.68.0.1",
    );
    assert.equal(
      resolveClientIp({ trust: "cloudflare", socketIp: "172.68.0.1", cfConnectingIp: "not-an-ip" }),
      "172.68.0.1",
    );
  });

  test("hops: the client-sent part of X-Forwarded-For is skipped", () => {
    // Client sends "6.6.6.6"; our one proxy appends the real client 198.51.100.7.
    assert.equal(
      resolveClientIp({ trust: 1, socketIp: "10.0.0.2", forwardedFor: "6.6.6.6, 198.51.100.7" }),
      "198.51.100.7",
    );
    // Two proxies: the second appends the first's address.
    assert.equal(
      resolveClientIp({ trust: 2, socketIp: "10.0.0.3", forwardedFor: "6.6.6.6, 198.51.100.7, 10.0.0.2" }),
      "198.51.100.7",
    );
  });

  test("hops: spoofing more entries doesn't change the answer", () => {
    const real = "198.51.100.7";
    for (const sent of ["", "1.1.1.1", "1.1.1.1, 2.2.2.2, 3.3.3.3"]) {
      const forwardedFor = [sent, real].filter(Boolean).join(", ");
      assert.equal(resolveClientIp({ trust: 1, socketIp: "10.0.0.2", forwardedFor }), real);
    }
  });

  test("hops: a garbage entry falls back to the socket", () => {
    assert.equal(resolveClientIp({ trust: 1, socketIp: "10.0.0.2", forwardedFor: "1.1.1.1, nonsense" }), "10.0.0.2");
  });

  test("hops: a short chain uses the farthest address", () => {
    assert.equal(resolveClientIp({ trust: 2, socketIp: "10.0.0.3", forwardedFor: "198.51.100.7" }), "198.51.100.7");
    assert.equal(resolveClientIp({ trust: 2, socketIp: "10.0.0.3" }), "10.0.0.3");
  });
});
