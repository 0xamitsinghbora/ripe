import assert from "node:assert/strict";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, describe, test } from "node:test";
import { gzipSync } from "node:zlib";
import {
  fetchPublicPage,
  isPublicAddress,
  parsePublicUrl,
  UnsafeUrlError,
} from "../src/net/publicFetch";

describe("isPublicAddress", () => {
  for (const ip of [
    "169.254.169.254", // cloud metadata
    "0.0.0.0",
    "127.0.0.1",
    "127.1.2.3",
    "10.0.0.5",
    "172.16.0.1",
    "172.31.255.255",
    "192.168.1.1",
    "100.64.0.1",
    "224.0.0.1",
    "255.255.255.255",
    "::",
    "::1",
    "::ffff:127.0.0.1",
    "::ffff:7f00:1",
    "::ffff:a9fe:a9fe",
    "fc00::1",
    "fd12:3456::1",
    "fe80::1",
    "fe80::1%eth0",
    "64:ff9b::7f00:1",
    "2002:7f00:1::1",
    "not-an-ip",
  ]) {
    test(`blocks ${ip}`, () => { assert.equal(isPublicAddress(ip), false); });
  }
  for (const ip of ["8.8.8.8", "1.1.1.1", "172.32.0.1", "2606:4700:4700::1111", "2a00:1450:4001::200e"]) {
    test(`allows ${ip}`, () => { assert.equal(isPublicAddress(ip), true); });
  }
});

describe("parsePublicUrl", () => {
  for (const url of [
    "http://2130706433/", // decimal 127.0.0.1
    "http://0177.0.0.1/", // octal
    "http://0x7f.0.0.1/", // hex
    "http://127.1/",
    "http://0/",
    "http://169.254.169.254/latest/meta-data/",
    "http://[::1]/",
    "http://[::ffff:127.0.0.1]/",
    "http://[fe80::1]/",
    "http://localhost/",
    "http://LOCALHOST./",
    "http://api.localhost/",
    "http://printer.local/",
    "http://metadata.google.internal/",
    "http://intranet/",
    "ftp://example.com/",
    "file:///etc/passwd",
    "http://user:pw@example.com/",
    "not a url",
  ]) {
    test(`rejects ${url}`, () => { assert.throws(() => parsePublicUrl(url), UnsafeUrlError); });
  }
  test("accepts a public URL", () => {
    assert.equal(parsePublicUrl("https://example.com/recipe?id=1").hostname, "example.com");
  });
});

describe("fetchPublicPage", () => {
  let server: http.Server;
  let port = 0;
  const routes: Partial<Record<string, (res: http.ServerResponse) => void>> = {
    "/page": (res) => {
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      res.end("<title>Dal</title>");
    },
    "/gzip": (res) => {
      res.writeHead(200, { "content-type": "text/html", "content-encoding": "gzip" });
      res.end(gzipSync("<title>Zipped</title>"));
    },
    "/huge": (res) => {
      res.writeHead(200, { "content-type": "text/html" });
      // Never ends on its own; the reader must stop it.
      const chunk = "x".repeat(16 * 1024);
      const timer = setInterval(() => res.write(chunk), 1);
      res.on("close", () => { clearInterval(timer); });
    },
    "/json": (res) => {
      res.writeHead(200, { "content-type": "application/json" });
      res.end("{}");
    },
    "/to-page": (res) => { redirect(res, "/page"); },
    "/to-private-name": (res) => { redirect(res, `http://evil.test:${port}/page`); },
    "/to-metadata": (res) => { redirect(res, "http://169.254.169.254/latest/meta-data/"); },
    "/to-decimal": (res) => { redirect(res, "http://2130706433/"); },
    "/to-file": (res) => { redirect(res, "file:///etc/passwd"); },
    "/loop": (res) => { redirect(res, "/loop"); },
  };
  function redirect(res: http.ServerResponse, location: string) {
    res.writeHead(302, { location });
    res.end();
  }

  // "site.test" stands in for a public site; only it may reach the loopback test server.
  const records: Partial<Record<string, { address: string; family: number }[]>> = {
    "site.test": [{ address: "127.0.0.1", family: 4 }],
    "evil.test": [{ address: "10.0.0.1", family: 4 }],
    "mixed.test": [
      { address: "127.0.0.1", family: 4 },
      { address: "169.254.169.254", family: 4 },
    ],
  };
  const options = {
    resolve: (host: string) => {
      const found = records[host];
      if (!found) return Promise.reject(Object.assign(new Error(`ENOTFOUND ${host}`), { code: "ENOTFOUND" }));
      return Promise.resolve(found);
    },
    allowAddress: (a: string) => a === "127.0.0.1" || isPublicAddress(a),
  };
  const at = (path: string, host = "site.test") => `http://${host}:${port}${path}`;

  before(async () => {
    server = http.createServer((req, res) => {
      const handler = routes[req.url ?? ""];
      if (handler) handler(res);
      else {
        res.writeHead(404);
        res.end();
      }
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    port = (server.address() as AddressInfo).port;
  });
  after(() => {
    server.closeAllConnections();
    server.close();
  });

  test("reads an HTML page", async () => {
    const page = await fetchPublicPage(at("/page"), options);
    assert.equal(page.body, "<title>Dal</title>");
    assert.equal(page.truncated, false);
  });

  test("decodes gzip", async () => {
    assert.equal((await fetchPublicPage(at("/gzip"), options)).body, "<title>Zipped</title>");
  });

  test("follows a same-site redirect", async () => {
    const page = await fetchPublicPage(at("/to-page"), options);
    assert.equal(page.body, "<title>Dal</title>");
    assert.equal(new URL(page.url).pathname, "/page");
  });

  test("stops reading at maxBytes", async () => {
    const page = await fetchPublicPage(at("/huge"), { ...options, maxBytes: 100_000 });
    assert.equal(page.body.length, 100_000);
    assert.equal(page.truncated, true);
  });

  test("refuses non-HTML content", async () => {
    await assert.rejects(fetchPublicPage(at("/json"), options), /content type/);
  });

  test("refuses a name that resolves to a private address", async () => {
    await assert.rejects(fetchPublicPage(at("/page", "evil.test"), options), UnsafeUrlError);
  });

  test("refuses a name with any private record among public ones", async () => {
    await assert.rejects(fetchPublicPage(at("/page", "mixed.test"), options), UnsafeUrlError);
  });

  for (const path of ["/to-private-name", "/to-metadata", "/to-decimal", "/to-file"]) {
    test(`refuses redirect ${path}`, async () => {
      await assert.rejects(fetchPublicPage(at(path), options), UnsafeUrlError);
    });
  }

  test("gives up after 3 redirects", async () => {
    await assert.rejects(fetchPublicPage(at("/loop"), options), /Too many redirects/);
  });

  test("by default refuses loopback even through DNS", async () => {
    await assert.rejects(
      fetchPublicPage(at("/page"), { resolve: options.resolve }),
      UnsafeUrlError,
    );
  });
});
