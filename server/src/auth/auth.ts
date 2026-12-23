import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { bearer, emailOTP } from "better-auth/plugins";
import type { Db } from "../db/client";
import { account, session, user, verification } from "../db/schema";
import { isLocalDevOrigin } from "../net/devOrigin";
import { restoreQuotaFromTombstone } from "../services/entitlements";
import type { ValkeyClient } from "../services/valkey";

const RESEND_EMAILS_URL = "https://api.resend.com/emails";
const DEV_TRUSTED_ORIGINS = [
  "http://localhost:8000",
  "http://localhost:8081",
  "http://127.0.0.1:8081",
  "http://localhost:19006",
] as const;

export type AuthConfig = {
  db: Db;
  valkey?: ValkeyClient | null;
  secret: string;
  baseURL: string;
  resendApiKey?: string;
  emailFrom?: string;
  /** When false (production), refuses to log OTPs to stdout if `resendApiKey` is missing. */
  allowLocalOtpFallback?: boolean;
  apple?: { clientId: string; clientSecret?: string; appBundleIdentifier?: string };
  google?: { clientId: string; clientSecret: string };
  /** In local dev/tests when Resend is unconfigured, captures or logs OTPs. */
  onLocalOtp?: (email: string, otp: string, type: string) => void;
  /** Called after a new user row is created. */
  onUserCreated?: (user: { id: string; email: string; name: string; region?: string | null }) => void;
};

export type AuthSessionUser = {
  id: string;
  email: string;
  name: string;
  region: string;
  createdAt: Date;
};

/**
 * Sends OTP via Resend when configured, or logs to stdout in local dev
 * so email sign-in works with zero external SaaS keys. Fails closed in
 * production if `RESEND_API_KEY` is missing.
 */
export async function sendOtpEmail(
  config: Pick<AuthConfig, "resendApiKey" | "emailFrom" | "allowLocalOtpFallback" | "onLocalOtp">,
  params: { email: string; otp: string; type: string },
): Promise<void> {
  if (config.resendApiKey) {
    const res = await fetch(RESEND_EMAILS_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.resendApiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: config.emailFrom ?? "Ripe <noreply@ripe.app>",
        to: [params.email],
        subject: `Your Ripe sign-in code: ${params.otp}`,
        text: `Your Ripe verification code is ${params.otp}. It expires in 10 minutes.`,
      }),
    });
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      throw new Error(`Resend email failed (${res.status}): ${body}`);
    }
    return;
  }

  if (config.onLocalOtp) {
    config.onLocalOtp(params.email, params.otp, params.type);
    return;
  }

  if (config.allowLocalOtpFallback === false) {
    throw new Error("Email OTP delivery is not configured (missing RESEND_API_KEY)");
  }

  console.log(`[auth:dev] OTP for ${params.email} (${params.type}): ${params.otp}`);
}

export function createAuth(config: AuthConfig) {
  const socialProviders: Record<
    string,
    { clientId: string; clientSecret?: string; appBundleIdentifier?: string }
  > = {};
  if (config.apple && (config.apple.clientId || config.apple.appBundleIdentifier)) {
    socialProviders.apple = {
      clientId: config.apple.clientId || config.apple.appBundleIdentifier || "com.ripe.app",
      ...(config.apple.clientSecret ? { clientSecret: config.apple.clientSecret } : {}),
      ...(config.apple.appBundleIdentifier
        ? { appBundleIdentifier: config.apple.appBundleIdentifier }
        : {}),
    };
  }
  if (config.google?.clientId && config.google.clientSecret) {
    socialProviders.google = config.google;
  }

  let baseOrigin: string | undefined;
  try {
    baseOrigin = new URL(config.baseURL).origin;
  } catch {
    baseOrigin = undefined;
  }

  return betterAuth({
    secret: config.secret,
    baseURL: config.baseURL,
    basePath: "/api/auth",
    database: drizzleAdapter(config.db, {
      provider: "pg",
      schema: { user, session, account, verification },
    }),
    ...(config.valkey
      ? {
          secondaryStorage: {
            get: async (key: string) => {
              try {
                return (await config.valkey?.get(`ba:${key}`)) ?? null;
              } catch {
                return null;
              }
            },
            set: async (key: string, value: string, ttl?: number) => {
              try {
                if (ttl && ttl > 0) await config.valkey?.set(`ba:${key}`, value, "EX", ttl);
                else await config.valkey?.set(`ba:${key}`, value);
              } catch {
                // Non-fatal: Better Auth falls back to Postgres.
              }
            },
            delete: async (key: string) => {
              try {
                await config.valkey?.del(`ba:${key}`);
              } catch {
                // Non-fatal.
              }
            },
            getAndDelete: async (key: string) => {
              try {
                const v = config.valkey;
                if (!v) return null;
                const full = `ba:${key}`;
                const res = await v.multi().get(full).del(full).exec();
                const val = res?.[0]?.[1];
                return typeof val === "string" ? val : null;
              } catch {
                return null;
              }
            },
            increment: async (key: string, ttl?: number) => {
              const v = config.valkey;
              if (!v) return 1;
              const full = `ba:${key}`;
              const count = await v.incr(full);
              if (count === 1 && ttl && ttl > 0) await v.expire(full, ttl);
              return count;
            },
          },
        }
      : {}),
    session: {
      expiresIn: 60 * 60 * 24 * 30,
      updateAge: 60 * 60 * 24,
      cookieCache: {
        enabled: true,
        maxAge: 120,
      },
    },
    trustedOrigins: [
      "ripe://",
      ...DEV_TRUSTED_ORIGINS,
      "exp://",
      ...(baseOrigin && !isLocalDevOrigin(baseOrigin) ? [baseOrigin] : []),
    ],
    advanced: {
      // Mobile native HTTP clients (iOS NSURLSession / Android OkHttp) omit Origin headers;
      // Ripe authenticates API calls via Bearer tokens rather than browser cookies.
      disableOriginCheck: true,
      disableCSRFCheck: true,
    },
    user: {
      additionalFields: {
        region: {
          type: "string",
          required: false,
          defaultValue: "IN",
        },
      },
    },
    account: {
      accountLinking: {
        enabled: true,
        trustedProviders: ["google", "apple", "email-otp"],
        allowDifferentEmails: true,
      },
    },
    databaseHooks: {
      user: {
        create: {
          after: async (created) => {
            await restoreQuotaFromTombstone({
              db: config.db,
              valkey: config.valkey,
              secret: config.secret,
              userId: created.id,
              email: created.email,
            }).catch((err: unknown) => {
              console.error("[auth] quota tombstone restore failed", err);
            });
            try {
              const region = (created as typeof created & { region?: string | null }).region;
              config.onUserCreated?.({
                id: created.id,
                email: created.email,
                name: created.name,
                region,
              });
            } catch {
              // Non-fatal analytics hook.
            }
          },
        },
      },
    },
    socialProviders,
    plugins: [
      bearer(),
      emailOTP({
        otpLength: 6,
        expiresIn: 600,
        async sendVerificationOTP({ email, otp, type }) {
          await sendOtpEmail(config, { email, otp, type });
        },
      }),
    ],
  });
}

export type RipeAuth = ReturnType<typeof createAuth>;

export async function getSessionWithToken(
  auth: RipeAuth,
  headers: Headers,
): Promise<{ user: AuthSessionUser; token: string } | null> {
  try {
    const result = await auth.api.getSession({ headers });
    if (!result?.user || !result.session.token) return null;
    const u = result.user as typeof result.user & { region?: string };
    return {
      token: result.session.token,
      user: {
        id: u.id,
        email: u.email,
        name: u.name,
        region: typeof u.region === "string" && u.region ? u.region : "IN",
        createdAt: u.createdAt instanceof Date ? u.createdAt : new Date(u.createdAt),
      },
    };
  } catch {
    return null;
  }
}

export async function getSessionUser(auth: RipeAuth, headers: Headers): Promise<AuthSessionUser | null> {
  const sessionResult = await getSessionWithToken(auth, headers);
  return sessionResult?.user ?? null;
}
