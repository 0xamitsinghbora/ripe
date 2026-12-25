import type { McpAccessMode } from "../../../shared/mcp";

export const DEFAULT_MCP_ALLOWED_RETURN_ORIGINS = [
  "https://ripe.app",
  "https://chatgpt.com",
  "https://gemini.google.com",
] as const;

export const DEFAULT_MCP_DCR_ALLOWED_HOSTS = [
  "oauth-redirect.googleusercontent.com",
  "chatgpt.com",
  "claude.ai",
] as const;

export type McpConfig = {
  enabled: boolean;
  accessMode: McpAccessMode;
  publicBaseUrl: string;
  freeWeeklyLogs: number;
  freeTrialDays: number;
  allowedOauthRedirects: string[];
  dcrAllowedHosts: string[];
  allowedReturnOrigins: string[];
  iosStoreUrl?: string;
  androidStoreUrl?: string;
  allowLocalhost: boolean;
};

export function resolveMcpConfig(input?: Partial<McpConfig>): McpConfig {
  const publicBaseUrl = (input?.publicBaseUrl ?? "http://localhost:8000").replace(/\/+$/, "");
  const allowedReturnOrigins =
    input?.allowedReturnOrigins && input.allowedReturnOrigins.length > 0
      ? input.allowedReturnOrigins
      : [...DEFAULT_MCP_ALLOWED_RETURN_ORIGINS];
  const dcrAllowedHosts =
    input?.dcrAllowedHosts && input.dcrAllowedHosts.length > 0
      ? input.dcrAllowedHosts.map((h) => h.trim().toLowerCase()).filter(Boolean)
      : [...DEFAULT_MCP_DCR_ALLOWED_HOSTS];
  return {
    enabled: input?.enabled ?? false,
    accessMode: input?.accessMode ?? "trial_21d",
    publicBaseUrl,
    freeWeeklyLogs: input?.freeWeeklyLogs ?? 3,
    freeTrialDays: input?.freeTrialDays ?? 7,
    allowedOauthRedirects: input?.allowedOauthRedirects ?? [],
    dcrAllowedHosts,
    allowedReturnOrigins,
    iosStoreUrl: input?.iosStoreUrl,
    androidStoreUrl: input?.androidStoreUrl,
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
