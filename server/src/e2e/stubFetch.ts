import { E2E_BARCODE, E2E_OFF_PRODUCT } from "./fixtures";

const OFF_HOSTS = new Set(["world.openfoodfacts.org", "world.openfoodfacts.net"]);

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

/**
 * The e2e server's outbound network: Open Food Facts answers from the
 * fixture, and every other external call fails, so a run never depends on
 * (or quietly reaches) the internet.
 */
export function e2eResponse(url: URL): Response {
  if (OFF_HOSTS.has(url.hostname)) {
    const code = /\/product\/(\d+)\.json$/.exec(url.pathname)?.[1];
    return code === E2E_BARCODE
      ? json({ status: 1, code, product: E2E_OFF_PRODUCT })
      : json({ status: 0, status_verbose: "product not found" });
  }
  return json({ error: `e2e server blocks outbound calls (${url.hostname})` }, 503);
}

/** Replaces global fetch for external hosts; localhost still goes through. */
export function installE2eFetch(): void {
  const realFetch = globalThis.fetch;
  globalThis.fetch = (input, init) => {
    const raw = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    const url = new URL(raw);
    if (url.hostname === "localhost" || url.hostname === "127.0.0.1") return realFetch(input, init);
    return Promise.resolve(e2eResponse(url));
  };
}

/** Recipe pages are read with node:http, not fetch, so they need their own block. */
export function blockedRecipePage(url: string): Promise<string> {
  return Promise.reject(new Error(`e2e server blocks outbound calls (${new URL(url).hostname})`));
}
