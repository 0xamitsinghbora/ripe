import { verifyWithJwks } from "hono/jwt";
import type { AuthProvider } from "../../../shared/api";
import { ApiError } from "../http";
import { sha256 } from "./tokens";

/** What a verified Apple / Google ID token says about the person. */
export type VerifiedIdentity = {
  provider: AuthProvider;
  /** Stable per-app user id from the provider. */
  subject: string;
  email: string | null;
  /** Only a verified email may be used to match an existing account. */
  emailVerified: boolean;
};

/** Verifies an ID token, throwing `invalid_token` when it is not genuine. */
export type IdTokenVerifier = (
  provider: AuthProvider,
  idToken: string,
  options: { nonce?: string }
) => Promise<VerifiedIdentity>;

type JsonWebKey = { kid?: string; alg?: string } & Record<string, unknown>;

const PROVIDERS = {
  apple: {
    jwksUri: "https://appleid.apple.com/auth/keys",
    issuer: "https://appleid.apple.com",
  },
  google: {
    jwksUri: "https://www.googleapis.com/oauth2/v3/certs",
    issuer: /^(https:\/\/)?accounts\.google\.com$/,
  },
} as const;

/** Both providers rotate keys rarely; refetch early only for an unknown `kid`. */
const JWKS_TTL_MS = 6 * 60 * 60 * 1000;

/**
 * Checks signature (against the provider's published keys), issuer, audience
 * and expiry. Audiences are the app's client ids: the iOS bundle id (and the
 * Services ID, if web sign-in is added) for Apple; the web and iOS OAuth client
 * ids for Google.
 */
export function createIdTokenVerifier(options: {
  appleAudiences: string[];
  googleAudiences: string[];
  fetchJwks?: (uri: string) => Promise<JsonWebKey[]>;
}): IdTokenVerifier {
  const audiences: Record<AuthProvider, string[]> = {
    apple: options.appleAudiences,
    google: options.googleAudiences,
  };
  const fetchJwks = options.fetchJwks ?? defaultFetchJwks;
  const cache = new Map<string, { keys: JsonWebKey[]; fetchedAt: number }>();

  async function keysFor(uri: string, kid: string | undefined): Promise<JsonWebKey[]> {
    const cached = cache.get(uri);
    const fresh = cached && Date.now() - cached.fetchedAt < JWKS_TTL_MS;
    if (fresh && cached.keys.some((key) => key.kid === kid)) return cached.keys;
    try {
      const keys = await fetchJwks(uri);
      cache.set(uri, { keys, fetchedAt: Date.now() });
      return keys;
    } catch (error) {
      if (cached) return cached.keys;
      console.error(`[auth] could not fetch ${uri}`, error);
      throw new ApiError("upstream_failed", "Couldn't reach the sign-in provider. Try again.");
    }
  }

  return async (provider, idToken, { nonce }) => {
    const config = PROVIDERS[provider];
    const aud = audiences[provider];
    if (aud.length === 0) {
      throw new ApiError("bad_request", `${provider} sign-in is not configured on this server`);
    }

    const kid = headerKid(idToken);
    const keys = await keysFor(config.jwksUri, kid);

    let payload: Record<string, unknown>;
    try {
      payload = await verifyWithJwks(idToken, {
        // The hono type wants its own JWK shape; the provider's keys are standard JWKs.
        keys: keys as unknown as Parameters<typeof verifyWithJwks>[1]["keys"],
        allowedAlgorithms: ["RS256"],
        verification: { iss: config.issuer, aud },
      });
    } catch {
      throw new ApiError("invalid_token", "That sign-in didn't go through. Try again.");
    }

    // Apple embeds SHA-256(nonce) so a token can't be replayed by someone else.
    if (provider === "apple" && (nonce === undefined || payload.nonce !== sha256(nonce))) {
      throw new ApiError("invalid_token", "That sign-in didn't go through. Try again.");
    }
    if (typeof payload.sub !== "string" || payload.sub.length === 0) {
      throw new ApiError("invalid_token", "That sign-in didn't go through. Try again.");
    }

    const email = typeof payload.email === "string" ? payload.email.trim().toLowerCase() : null;
    // Apple sends "true" as a string in some tokens.
    const emailVerified = payload.email_verified === true || payload.email_verified === "true";
    return { provider, subject: payload.sub, email, emailVerified };
  };
}

function headerKid(token: string): string | undefined {
  try {
    const header = JSON.parse(Buffer.from(token.split(".")[0] ?? "", "base64url").toString("utf8")) as {
      kid?: unknown;
    };
    return typeof header.kid === "string" ? header.kid : undefined;
  } catch {
    throw new ApiError("invalid_token", "That sign-in didn't go through. Try again.");
  }
}

async function defaultFetchJwks(uri: string): Promise<JsonWebKey[]> {
  const response = await fetch(uri, { signal: AbortSignal.timeout(10_000) });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const body = (await response.json()) as { keys?: JsonWebKey[] };
  if (!Array.isArray(body.keys)) throw new Error("JWKS response has no keys");
  return body.keys;
}

/** Comma-separated env value to a clean list. */
export function parseAudiences(value: string | undefined): string[] {
  return (value ?? "")
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
}
