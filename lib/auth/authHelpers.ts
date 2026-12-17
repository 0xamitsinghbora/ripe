import { ApiRequestError } from "../api/errors";

export function formatAppleFullName(
  fullName?: { givenName?: string | null; familyName?: string | null } | null,
): string | undefined {
  if (!fullName) return undefined;
  const parts = [fullName.givenName, fullName.familyName]
    .map((p) => (typeof p === "string" ? p.trim() : ""))
    .filter(Boolean);
  return parts.length > 0 ? parts.join(" ") : undefined;
}

export function buildOAuthStartUrl(params: {
  baseUrl: string;
  provider: "google" | "apple";
  redirectUri: string;
}): string {
  const base = params.baseUrl.replace(/\/$/, "");
  return `${base}/v1/auth/oauth/start?provider=${encodeURIComponent(params.provider)}&redirect_uri=${encodeURIComponent(params.redirectUri)}`;
}

export function parseOAuthCallbackUrl(url: string): { code?: string; error?: string } {
  try {
    const parsed = new URL(url);
    const error = parsed.searchParams.get("error")?.trim();
    if (error) return { error };
    const code = parsed.searchParams.get("code")?.trim();
    if (code) return { code };
    return { error: "Missing sign-in confirmation code" };
  } catch {
    return { error: "Invalid sign-in callback URL" };
  }
}

export function isAuthRequiredError(error: unknown): boolean {
  return error instanceof ApiRequestError && error.code === "unauthorized";
}
