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
  linkTicket?: string;
}): string {
  const base = params.baseUrl.replace(/\/$/, "");
  const qs = new URLSearchParams({
    provider: params.provider,
    redirect_uri: params.redirectUri,
  });
  if (params.linkTicket) {
    qs.set("link_ticket", params.linkTicket);
  }
  return `${base}/v1/auth/oauth/start?${qs.toString()}`;
}

export function parseOAuthCallbackUrl(url: string): {
  code?: string;
  linked?: boolean;
  error?: string;
} {
  try {
    const parsed = new URL(url);
    const error = parsed.searchParams.get("error")?.trim();
    if (error) return { error };
    if (parsed.searchParams.get("linked") === "1") return { linked: true };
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

export function resolveExplicitRegion(region?: string | null): string | undefined {
  const normalized = region?.trim().toUpperCase();
  return normalized && /^[A-Z]{2}$/.test(normalized) ? normalized : undefined;
}

/**
 * Computes profile updates to send after sign-in without overwriting an existing
 * user's server region when the local device has not completed onboarding yet.
 */
export function resolveSessionUpdates(params: {
  existingEmail: string;
  existingName?: string;
  existingRegion?: string;
  requestedRegion?: string;
  displayName?: string;
}): {
  updates: Record<string, string>;
  nextName: string;
  nextRegion: string;
} {
  const explicitRegion = resolveExplicitRegion(params.requestedRegion);
  const existingRegion = resolveExplicitRegion(params.existingRegion);
  const nextRegion = explicitRegion ?? existingRegion ?? "IN";
  const trimmedDisplay = params.displayName?.trim();
  const normalizedEmail = params.existingEmail.trim().toLowerCase();
  const nextName = trimmedDisplay || params.existingName || normalizedEmail.split("@")[0] || "User";

  const updates: Record<string, string> = {};
  if (explicitRegion && existingRegion !== explicitRegion) {
    updates.region = explicitRegion;
  }
  if (trimmedDisplay && params.existingName !== trimmedDisplay) {
    updates.name = trimmedDisplay;
  }
  return { updates, nextName, nextRegion };
}
