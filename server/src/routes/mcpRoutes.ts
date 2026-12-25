// eslint-disable-next-line import/no-unresolved -- package.json exports map resolved by Node & tsc
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import type { Context, Hono } from "hono";
import { getCookie, setCookie } from "hono/cookie";
import { MCP_SCOPES, type McpSourceHost } from "../../../shared/mcp";
import { getSessionUser, type RipeAuth } from "../auth/auth";
import { ApiError } from "../http";
import type { RateLimiter } from "../rateLimit";
import { resolveStrictCheckoutReturnUrl } from "../services/billing";
import { isExactRedirectUriAllowed, isMatchingPublicOrigin } from "../mcp/config";
import { registerDynamicOauthClient } from "../mcp/dcr";
import { renderCheckoutReturnPage, renderConsentPage, renderSignInRequiredPage } from "../mcp/html";
import {
  detectOpenPageDevice,
  getDeepLinkForSection,
  normalizeOpenSection,
  normalizeOpenSource,
  renderOpenRipePage,
} from "../mcp/openPage";
import {
  consumeAuthorizationCode,
  findActiveOauthClient,
  generateOpaqueToken,
  issueTokenPair,
  parseRequestedScopes,
  revokeToken,
  rotateRefreshToken,
  safeEqualString,
  storeAuthorizationCode,
  verifyMcpAccessToken,
  verifyPkceS256,
} from "../mcp/oauth";
import { createRipeMcpServer } from "../mcp/server";
import { loadAuthSessionUser, type McpToolDeps } from "../mcp/tools";

const CSRF_COOKIE_NAME = "ripe_mcp_csrf";

function detectSourceHost(clientId: string): McpSourceHost {
  const lower = clientId.toLowerCase();
  if (lower.includes("chatgpt") || lower.includes("openai")) return "chatgpt";
  if (lower.includes("gemini") || lower.includes("google")) return "gemini";
  if (lower.includes("claude") || lower.includes("anthropic")) return "claude";
  return "other";
}

function appendQuery(baseUrl: string, params: Record<string, string>): string {
  const url = new URL(baseUrl);
  for (const [k, v] of Object.entries(params)) {
    url.searchParams.set(k, v);
  }
  return url.toString();
}

function readBearerToken(c: Context): string | null {
  const header = c.req.header("authorization") ?? "";
  const match = /^Bearer\s+(\S+)$/i.exec(header.trim());
  return match?.[1] ?? null;
}

async function parseFormOrJson(c: Context): Promise<Record<string, string | undefined>> {
  const ct = (c.req.header("content-type") ?? "").toLowerCase();
  const out: Record<string, string | undefined> = {};
  if (ct.includes("application/json")) {
    const raw = (await c.req.json().catch(() => null)) as Record<string, unknown> | null;
    if (raw && typeof raw === "object") {
      for (const [k, v] of Object.entries(raw)) {
        if (typeof v === "string") out[k] = v;
      }
    }
    return out;
  }
  const form = await c.req.parseBody().catch(() => ({}));
  for (const [k, v] of Object.entries(form)) {
    if (typeof v === "string") out[k] = v;
  }
  return out;
}

export type McpRoutesDeps = McpToolDeps & {
  auth: RipeAuth;
  authProviders?: {
    appleOAuth?: boolean;
    googleOAuth?: boolean;
  };
  oauthLimit: RateLimiter;
  oauthRegisterLimit?: RateLimiter;
  mcpLimit: RateLimiter;
  requestIp: (c: Context) => string;
};

export function registerMcpRoutes(app: Hono, deps: McpRoutesDeps): void {
  const baseUrl = deps.config.publicBaseUrl;
  const resourceMetadataUrl = `${baseUrl}/.well-known/oauth-protected-resource`;

  const ensureEnabled = () => {
    if (!deps.config.enabled) {
      throw new ApiError("ai_unavailable", "MCP server is currently disabled.");
    }
  };

  // --- OAuth 2.1 Discovery (RFC 9728 + RFC 8414) -----------------------------

  app.get("/.well-known/oauth-protected-resource", async (c) => {
    await deps.oauthLimit(deps.requestIp(c));
    return c.json({
      resource: `${baseUrl}/mcp`,
      authorization_servers: [baseUrl],
      scopes_supported: [...MCP_SCOPES],
      bearer_methods_supported: ["header"],
    });
  });

  app.get("/.well-known/oauth-authorization-server", async (c) => {
    await deps.oauthLimit(deps.requestIp(c));
    return c.json({
      issuer: baseUrl,
      authorization_endpoint: `${baseUrl}/oauth/authorize`,
      token_endpoint: `${baseUrl}/oauth/token`,
      registration_endpoint: `${baseUrl}/oauth/register`,
      revocation_endpoint: `${baseUrl}/oauth/revoke`,
      response_types_supported: ["code"],
      grant_types_supported: ["authorization_code", "refresh_token"],
      code_challenge_methods_supported: ["S256"],
      scopes_supported: [...MCP_SCOPES],
      token_endpoint_auth_methods_supported: ["none"],
    });
  });

  // --- RFC 7591 Dynamic Client Registration (1-Click Connect) ----------------

  app.post("/oauth/register", async (c) => {
    ensureEnabled();
    await (deps.oauthRegisterLimit ?? deps.oauthLimit)(deps.requestIp(c));
    const body: unknown = await c.req.json().catch(() => null);
    if (!body || typeof body !== "object") {
      throw new ApiError("bad_request", "Body must be JSON");
    }
    const client = await registerDynamicOauthClient({
      db: deps.db,
      body,
      config: deps.config,
    });
    return c.json(client, 201);
  });

  // --- Social Sign-In Bridge (Google / Apple -> back to /oauth/authorize) ----

  app.get("/oauth/social", async (c) => {
    ensureEnabled();
    await deps.oauthLimit(deps.requestIp(c));
    const provider = c.req.query("provider");
    if (provider !== "google" && provider !== "apple") {
      throw new ApiError("bad_request", "Unsupported sign-in provider");
    }
    const configured =
      provider === "google"
        ? Boolean(deps.authProviders?.googleOAuth)
        : Boolean(deps.authProviders?.appleOAuth);
    if (!configured) {
      throw new ApiError("ai_unavailable", `${provider} sign-in is not configured on this server.`);
    }
    // Strictly allow relative same-origin return back to `/oauth/authorize?...` only.
    const next = c.req.query("next") ?? "";
    const safeCallback = next.startsWith("/oauth/authorize?") ? next : "/oauth/authorize";
    const socialRes = await deps.auth.api.signInSocial({
      body: { provider, callbackURL: safeCallback },
      headers: c.req.raw.headers,
      asResponse: true,
    });
    for (const cookie of socialRes.headers.getSetCookie()) {
      c.header("Set-Cookie", cookie, { append: true });
    }
    let targetUrl = socialRes.headers.get("location");
    if (!targetUrl) {
      const data = (await socialRes.json().catch(() => null)) as { url?: string } | null;
      targetUrl = data?.url ?? null;
    }
    if (!targetUrl) {
      throw new ApiError("upstream_failed", "Could not start social sign-in");
    }
    return c.redirect(targetUrl, 302);
  });

  // --- OAuth 2.1 Authorization + Consent UI (CSRF & Origin Protected) --------

  app.get("/oauth/authorize", async (c) => {
    ensureEnabled();
    await deps.oauthLimit(deps.requestIp(c));

    const clientId = c.req.query("client_id")?.trim() ?? "";
    const redirectUri = c.req.query("redirect_uri")?.trim() ?? "";
    const responseType = c.req.query("response_type")?.trim() ?? "";
    const codeChallenge = c.req.query("code_challenge")?.trim() ?? "";
    const codeChallengeMethod = c.req.query("code_challenge_method")?.trim() ?? "";
    const state = c.req.query("state") ?? "";
    const rawScope = c.req.query("scope");

    if (responseType !== "code") {
      throw new ApiError("bad_request", "Only response_type=code is supported");
    }
    if (codeChallengeMethod !== "S256" || codeChallenge.length < 43) {
      throw new ApiError("bad_request", "PKCE S256 code_challenge is required");
    }

    const client = await findActiveOauthClient(deps.db, clientId);
    if (!client) {
      throw new ApiError("bad_request", "Unknown or inactive OAuth client");
    }
    const allowedRedirects = [...client.redirectUris, ...deps.config.allowedOauthRedirects];
    if (!isExactRedirectUriAllowed(redirectUri, allowedRedirects)) {
      throw new ApiError("bad_request", "redirect_uri is not allowed for this client");
    }

    const user = await getSessionUser(deps.auth, c.req.raw.headers);
    if (!user) {
      const rawUrl = new URL(c.req.url);
      return c.html(
        renderSignInRequiredPage({
          googleOAuth: Boolean(deps.authProviders?.googleOAuth),
          appleOAuth: Boolean(deps.authProviders?.appleOAuth),
          returnTo: `${rawUrl.pathname}${rawUrl.search}`,
        }),
        401,
      );
    }

    const scopes = parseRequestedScopes(rawScope, client.allowedScopes);
    if (scopes.length === 0) {
      throw new ApiError("bad_request", "No valid scopes requested");
    }

    const csrfToken = generateOpaqueToken(24);
    setCookie(c, CSRF_COOKIE_NAME, csrfToken, {
      httpOnly: true,
      sameSite: "Lax",
      secure: baseUrl.startsWith("https://"),
      path: "/oauth/authorize",
      maxAge: 600,
    });

    return c.html(
      renderConsentPage({
        clientName: client.name,
        userEmail: user.email,
        scopes,
        csrfToken,
        clientId,
        redirectUri,
        state,
        codeChallenge,
        codeChallengeMethod,
        scopeString: scopes.join(" "),
      }),
    );
  });

  app.post("/oauth/authorize", async (c) => {
    ensureEnabled();
    await deps.oauthLimit(deps.requestIp(c));

    // Strict browser Origin check (never inherit mobile disableOriginCheck!).
    const origin = c.req.header("origin");
    if (!isMatchingPublicOrigin(origin, baseUrl)) {
      throw new ApiError("forbidden", "Invalid request origin");
    }

    const user = await getSessionUser(deps.auth, c.req.raw.headers);
    if (!user) {
      throw new ApiError("unauthorized", "Sign in required");
    }

    const body = await parseFormOrJson(c);
    const cookieCsrf = getCookie(c, CSRF_COOKIE_NAME) ?? "";
    const formCsrf = body.csrf_token ?? "";
    if (!cookieCsrf || !formCsrf || !safeEqualString(cookieCsrf, formCsrf)) {
      throw new ApiError("forbidden", "Invalid CSRF token");
    }

    const clientId = body.client_id ?? "";
    const redirectUri = body.redirect_uri ?? "";
    const state = body.state ?? "";
    const codeChallenge = body.code_challenge ?? "";
    const codeChallengeMethod = body.code_challenge_method ?? "";
    const decision = body.decision ?? "";

    const client = await findActiveOauthClient(deps.db, clientId);
    if (!client) throw new ApiError("bad_request", "Unknown or inactive OAuth client");
    const allowedRedirects = [...client.redirectUris, ...deps.config.allowedOauthRedirects];
    if (!isExactRedirectUriAllowed(redirectUri, allowedRedirects)) {
      throw new ApiError("bad_request", "redirect_uri is not allowed for this client");
    }
    if (codeChallengeMethod !== "S256" || codeChallenge.length < 43) {
      throw new ApiError("bad_request", "PKCE S256 code_challenge is required");
    }

    if (decision !== "allow") {
      return c.redirect(
        appendQuery(redirectUri, { error: "access_denied", ...(state ? { state } : {}) }),
        302,
      );
    }

    const scopes = parseRequestedScopes(body.scope, client.allowedScopes);
    if (scopes.length === 0) throw new ApiError("bad_request", "No valid scopes requested");

    const rawCode = `ripe_ac_${generateOpaqueToken(24)}`;
    await storeAuthorizationCode(deps.valkey, rawCode, {
      userId: user.id,
      clientId,
      redirectUri,
      scopes,
      codeChallenge,
    });

    return c.redirect(
      appendQuery(redirectUri, { code: rawCode, ...(state ? { state } : {}) }),
      302,
    );
  });

  // --- OAuth 2.1 Token Exchange, Refresh Rotation & Revocation ---------------

  app.post("/oauth/token", async (c) => {
    ensureEnabled();
    await deps.oauthLimit(deps.requestIp(c));
    const body = await parseFormOrJson(c);
    const grantType = body.grant_type ?? "";

    if (grantType === "authorization_code") {
      const code = body.code ?? "";
      const codeVerifier = body.code_verifier ?? "";
      const redirectUri = body.redirect_uri ?? "";
      const clientId = body.client_id ?? "";
      if (!code || !codeVerifier || !redirectUri) {
        return c.json({ error: "invalid_request", error_description: "Missing required parameters" }, 400);
      }

      const payload = await consumeAuthorizationCode(deps.valkey, code);
      if (!payload) {
        return c.json({ error: "invalid_grant", error_description: "Invalid or expired authorization code" }, 400);
      }
      if (clientId && payload.clientId !== clientId) {
        return c.json({ error: "invalid_grant", error_description: "client_id mismatch" }, 400);
      }
      if (payload.redirectUri !== redirectUri) {
        return c.json({ error: "invalid_grant", error_description: "redirect_uri mismatch" }, 400);
      }
      if (!verifyPkceS256(codeVerifier, payload.codeChallenge)) {
        return c.json({ error: "invalid_grant", error_description: "PKCE code_verifier mismatch" }, 400);
      }

      const pair = await issueTokenPair({
        db: deps.db,
        valkey: deps.valkey,
        userId: payload.userId,
        clientId: payload.clientId,
        scopes: payload.scopes,
      });
      deps.analytics?.capture(payload.userId, "mcp_connected", {
        client_id: payload.clientId,
        source_host: detectSourceHost(payload.clientId),
      });
      return c.json({
        access_token: pair.accessToken,
        token_type: "Bearer",
        expires_in: pair.expiresIn,
        refresh_token: pair.refreshToken,
        scope: pair.scope,
      });
    }

    if (grantType === "refresh_token") {
      const refreshToken = body.refresh_token ?? "";
      if (!refreshToken) {
        return c.json({ error: "invalid_request", error_description: "Missing refresh_token" }, 400);
      }
      const rotated = await rotateRefreshToken({
        db: deps.db,
        valkey: deps.valkey,
        rawRefreshToken: refreshToken,
        clientId: body.client_id ?? undefined,
      });
      if (!rotated) {
        return c.json({ error: "invalid_grant", error_description: "Invalid or expired refresh_token" }, 400);
      }
      return c.json({
        access_token: rotated.accessToken,
        token_type: "Bearer",
        expires_in: rotated.expiresIn,
        refresh_token: rotated.refreshToken,
        scope: rotated.scope,
      });
    }

    return c.json({ error: "unsupported_grant_type", error_description: "Unsupported grant_type" }, 400);
  });

  app.post("/oauth/revoke", async (c) => {
    await deps.oauthLimit(deps.requestIp(c));
    const body = await parseFormOrJson(c);
    if (body.token) {
      await revokeToken({ db: deps.db, valkey: deps.valkey, rawToken: body.token });
    }
    return c.json({ revoked: true });
  });

  // --- Clickable Ripe App Open / Download Landing Pages ----------------------

  app.get("/open/go", (c) => {
    const target = c.req.query("target");
    const section = normalizeOpenSection(c.req.query("section"));
    const sourceHost = normalizeOpenSource(c.req.query("src"));

    if (target === "ios" && deps.config.iosStoreUrl) {
      deps.analytics?.capture("mcp_bridge", "mcp_store_clicked", {
        platform: "ios",
        section,
        source_host: sourceHost,
      });
      return c.redirect(deps.config.iosStoreUrl, 302);
    }
    if (target === "android" && deps.config.androidStoreUrl) {
      deps.analytics?.capture("mcp_bridge", "mcp_store_clicked", {
        platform: "android",
        section,
        source_host: sourceHost,
      });
      return c.redirect(deps.config.androidStoreUrl, 302);
    }
    if (target === "deep_link") {
      deps.analytics?.capture("mcp_bridge", "mcp_store_clicked", {
        platform: "deep_link",
        section,
        source_host: sourceHost,
      });
      return c.redirect(getDeepLinkForSection(section), 302);
    }
    throw new ApiError("bad_request", "Invalid redirect target");
  });

  const handleOpenPage = (c: Context, rawSection?: string) => {
    const section = normalizeOpenSection(rawSection);
    const sourceHost = normalizeOpenSource(c.req.query("src"));
    const device = detectOpenPageDevice(c.req.header("user-agent"));
    deps.analytics?.capture("mcp_bridge", "mcp_open_page_viewed", {
      section,
      device,
      source_host: sourceHost,
    });
    return c.html(
      renderOpenRipePage({
        section,
        sourceHost,
        device,
        publicBaseUrl: deps.config.publicBaseUrl,
        iosStoreUrl: deps.config.iosStoreUrl,
        androidStoreUrl: deps.config.androidStoreUrl,
      }),
    );
  };

  app.get("/open", (c) => handleOpenPage(c, "home"));
  app.get("/open/:section", (c) => handleOpenPage(c, c.req.param("section")));

  // --- Checkout Return Confirmation Page -------------------------------------

  app.get("/checkout/return", async (c) => {
    await deps.oauthLimit(deps.requestIp(c));
    const status = c.req.query("status") === "cancel" ? "cancel" : "success";
    const candidate = c.req.query("returnTo");
    const safeReturnUrl = resolveStrictCheckoutReturnUrl(
      candidate,
      deps.config.allowedReturnOrigins,
      "",
      { allowLocalhost: deps.config.allowLocalhost },
    );
    return c.html(
      renderCheckoutReturnPage({
        status,
        safeReturnUrl: safeReturnUrl || undefined,
      }),
    );
  });

  // --- Streamable HTTP MCP Endpoint (/mcp) -----------------------------------

  app.all("/mcp", async (c) => {
    ensureEnabled();
    const rawToken = readBearerToken(c);
    if (!rawToken) {
      c.header("WWW-Authenticate", `Bearer resource_metadata="${resourceMetadataUrl}"`);
      return c.json({ error: { code: "unauthorized", message: "Bearer OAuth token required" } }, 401);
    }

    const token = await verifyMcpAccessToken({
      db: deps.db,
      valkey: deps.valkey,
      rawToken,
    });
    if (!token) {
      c.header("WWW-Authenticate", `Bearer error="invalid_token", resource_metadata="${resourceMetadataUrl}"`);
      return c.json({ error: { code: "unauthorized", message: "Invalid or expired OAuth token" } }, 401);
    }

    await deps.mcpLimit(`mcp:user:${token.userId}`);
    const user = await loadAuthSessionUser(deps.db, token.userId);
    if (!user) {
      c.header("WWW-Authenticate", `Bearer error="invalid_token", resource_metadata="${resourceMetadataUrl}"`);
      return c.json({ error: { code: "unauthorized", message: "Account not found" } }, 401);
    }

    const mcpServer = createRipeMcpServer(deps, {
      user,
      scopes: token.scopes,
      sourceHost: detectSourceHost(token.clientId),
    });
    const transport = new WebStandardStreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
      enableJsonResponse: true,
    });
    await mcpServer.connect(transport);
    try {
      return await transport.handleRequest(c.req.raw);
    } finally {
      await mcpServer.close().catch(() => undefined);
    }
  });
}
