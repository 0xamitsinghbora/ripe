import type { McpAccessMode } from "../../../shared/mcp";

export const DEFAULT_MCP_ALLOWED_RETURN_ORIGINS = [
  "https://ripe.app",
  "https://chatgpt.com",
  "https://gemini.google.com",
] as const;

export type McpConfig = {
  enabled: boolean;
  accessMode: McpAccessMode;
  publicBaseUrl: string;
  freeWeeklyLogs: number;
  allowedOauthRedirects: string[];
  allowedReturnOrigins: string[];
  allowLocalhost: boolean;
};

export function resolveMcpConfig(input?: Partial<McpConfig>): McpConfig {
  const publicBaseUrl = (input?.publicBaseUrl ?? "http://localhost:8000").replace(/\/+$/, "");
  const allowedReturnOrigins =
    input?.allowedReturnOrigins && input.allowedReturnOrigins.length > 0
      ? input.allowedReturnOrigins
      : [...DEFAULT_MCP_ALLOWED_RETURN_ORIGINS];
  return {
    enabled: input?.enabled ?? false,
    accessMode: input?.accessMode ?? "freemium_funnel",
    publicBaseUrl,
    freeWeeklyLogs: input?.freeWeeklyLogs ?? 3,
    allowedOauthRedirects: input?.allowedOauthRedirects ?? [],
    allowedReturnOrigins,
    allowLocalhost: input?.allowLocalhost ?? process.env.NODE_ENV !== "production",
  };
}

/** Strict exact-match check against registered client redirect URIs. */
export function isExactRedirectUriAllowed(
  candidate: string,
  allowedList: readonly string[],
): boolean {
  const trimmed = candidate.trim();
  if (!trimmed) return false;
  return allowedList.some((allowed) => allowed.trim() === trimmed);
}

/** Returns true only when `origin` exactly matches the configured MCP public origin. */
export function isMatchingPublicOrigin(origin: string | undefined, publicBaseUrl: string): boolean {
  if (!origin) return false;
  try {
    return new URL(origin.trim()).origin === new URL(publicBaseUrl).origin;
  } catch {
    return false;
  }
}
