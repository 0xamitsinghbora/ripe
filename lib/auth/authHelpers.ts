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

/**
 * Deduplicates concurrent and back-to-back exchanges of a single-use OAuth handoff
 * code so `WebBrowser.openAuthSessionAsync` and the deep-link fallback route
 * never race each other into a 401 on the second `/v1/auth/oauth/exchange` call.
 */
export function createOAuthExchangeCoalescer<T>(ttlMs = 120_000) {
  const inFlight = new Map<string, Promise<T>>();
  const completed = new Map<string, { value: T; expiresAt: number }>();

  return function exchangeOnce(
    code: string,
    fetcher: (trimmedCode: string) => Promise<T>,
    now = Date.now(),
  ): Promise<T> {
    const trimmed = code.trim();
    const cached = completed.get(trimmed);
    if (cached) {
      if (cached.expiresAt > now) return Promise.resolve(cached.value);
      completed.delete(trimmed);
    }

    const pending = inFlight.get(trimmed);
    if (pending) return pending;

    const promise = fetcher(trimmed)
      .then((value) => {
        const ts = Date.now();
        for (const [k, v] of completed) {
          if (v.expiresAt <= ts) completed.delete(k);
        }
        completed.set(trimmed, { value, expiresAt: ts + ttlMs });
        return value;
      })
      .finally(() => {
        inFlight.delete(trimmed);
      });

    inFlight.set(trimmed, promise);
    return promise;
  };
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

/**
 * Resolves the local user fields to store after attempting `/api/auth/update-user`,
 * avoiding optimistic writes of server-owned fields when the update call failed.
 */
export function firstQueryParam(value: string | string[] | undefined): string | undefined {
  const raw = Array.isArray(value) ? value[0] : value;
  const trimmed = raw?.trim();
  return trimmed || undefined;
}

export function normalizeOtpInput(raw: string): string {
  return raw.replace(/\D/g, "").slice(0, 6);
}

export function resolveNativeGoogleSignInConfig(params: {
  platform: string;
  webClientId?: string;
  iosClientId?: string;
  iosUrlScheme?: string;
}): { webClientId: string; iosClientId?: string } | null {
  const webClientId = params.webClientId?.trim();
  if (!webClientId) return null;
  if (params.platform === "android") {
    return { webClientId };
  }
  if (params.platform === "ios") {
    if (!params.iosUrlScheme?.trim()) return null;
    const iosClientId = params.iosClientId?.trim();
    return { webClientId, ...(iosClientId ? { iosClientId } : {}) };
  }
  return null;
}

export function shouldFallbackNativeGoogleError(
  error: unknown,
  playServicesNotAvailableCode?: string,
): boolean {
  const rec = error as { code?: unknown; message?: unknown } | null;
  const code = typeof rec?.code === "string" ? rec.code : "";
  if (playServicesNotAvailableCode && code === playServicesNotAvailableCode) {
    return true;
  }
  const msg = error instanceof Error ? error.message : typeof rec?.message === "string" ? rec.message : "";
  return (
    msg.includes("RNGoogleSignin") ||
    msg.includes("TurboModule") ||
    msg.includes("GoogleService-Info") ||
    msg.includes("iosClientId") ||
    msg.includes("CFBundleURLTypes") ||
    msg.includes("URL scheme")
  );
}

export function resolvePersistedSessionUser(params: {
  existingEmail: string;
  existingName?: string;
  existingRegion?: string;
  nextName: string;
  nextRegion: string;
  updateSucceeded: boolean;
}): { name: string; region: string } {
  if (params.updateSucceeded) {
    return { name: params.nextName, region: params.nextRegion };
  }
  const normalizedEmail = params.existingEmail.trim().toLowerCase();
  const fallbackName = params.existingName?.trim() || normalizedEmail.split("@")[0] || "User";
  const fallbackRegion = resolveExplicitRegion(params.existingRegion) ?? "IN";
  return { name: fallbackName, region: fallbackRegion };
}
