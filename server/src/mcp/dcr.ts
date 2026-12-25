import { randomUUID } from "node:crypto";
import { z } from "zod";
import { MCP_SCOPES } from "../../../shared/mcp";
import type { Db } from "../db/client";
import { mcpOauthClients } from "../db/schema";
import { ApiError } from "../http";
import type { McpConfig } from "./config";

/** RFC 7591 Dynamic Client Registration request schema (public PKCE-only clients). */
export const DcrRequestSchema = z.object({
  client_name: z.string().trim().min(1).max(100).optional(),
  redirect_uris: z.array(z.url()).min(1).max(10),
  token_endpoint_auth_method: z.enum(["none"]).optional(),
  grant_types: z.array(z.enum(["authorization_code", "refresh_token"])).max(2).optional(),
  response_types: z.array(z.enum(["code"])).max(1).optional(),
  scope: z.string().max(300).optional(),
});

/** Validates every DCR redirect URI against the strict HTTPS assistant host allowlist. */
export function isDcrRedirectUriAllowed(
  rawUri: string,
  allowedHosts: readonly string[],
  allowLocalhost: boolean,
): boolean {
  let parsed: URL;
  try {
    parsed = new URL(rawUri.trim());
  } catch {
    return false;
  }
  if (parsed.username || parsed.password) return false;
  const host = parsed.hostname.toLowerCase();
  const isLocal = allowLocalhost && parsed.protocol === "http:" && (host === "localhost" || host === "127.0.0.1");
  if (isLocal) return true;
  if (parsed.protocol !== "https:") return false;
  return allowedHosts.includes(host);
}

/**
 * Registers a public PKCE-only OAuth 2.1 client dynamically (RFC 7591) so
 * ChatGPT and Gemini can connect in 1 click without manual Client ID setup.
 */
export async function registerDynamicOauthClient(params: {
  db: Db;
  body: unknown;
  config: McpConfig;
}) {
  const parsed = DcrRequestSchema.safeParse(params.body);
  if (!parsed.success) {
    throw new ApiError("bad_request", "Invalid dynamic client registration payload");
  }
  const redirectUris = [...new Set(parsed.data.redirect_uris.map((u) => u.trim()))];
  for (const uri of redirectUris) {
    if (!isDcrRedirectUriAllowed(uri, params.config.dcrAllowedHosts, params.config.allowLocalhost)) {
      throw new ApiError(
        "bad_request",
        `redirect_uri host is not allowed for dynamic registration: ${uri}`,
      );
    }
  }

  const clientId = `dcr_${randomUUID().replace(/-/g, "")}`;
  const clientName = parsed.data.client_name?.trim() || "AI Assistant";
  const allowedScopeSet = new Set<string>(MCP_SCOPES);
  const requestedScopes = parsed.data.scope
    ? parsed.data.scope
        .trim()
        .split(/\s+/)
        .filter((s) => allowedScopeSet.has(s))
    : [];
  const allowedScopes = requestedScopes.length > 0 ? [...new Set(requestedScopes)] : [...MCP_SCOPES];

  await params.db.insert(mcpOauthClients).values({
    clientId,
    name: clientName,
    redirectUris,
    allowedScopes,
    isActive: true,
  });

  return {
    client_id: clientId,
    client_id_issued_at: Math.floor(Date.now() / 1000),
    client_name: clientName,
    redirect_uris: redirectUris,
    token_endpoint_auth_method: "none" as const,
    grant_types: ["authorization_code", "refresh_token"],
    response_types: ["code"],
    scope: allowedScopes.join(" "),
  };
}
