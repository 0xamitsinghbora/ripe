import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { bearer, emailOTP } from "better-auth/plugins";
import type { Db } from "../db/client";
import { account, session, user, verification } from "../db/schema";

export type AuthConfig = {
  db: Db;
  secret: string;
  baseURL: string;
  resendApiKey?: string;
  emailFrom?: string;
  apple?: { clientId: string; clientSecret: string };
  google?: { clientId: string; clientSecret: string };
  /** In local dev/tests when Resend is unconfigured, captures or logs OTPs. */
  onLocalOtp?: (email: string, otp: string, type: string) => void;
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
 * so email sign-in works with zero external SaaS keys.
 */
async function sendOtpEmail(
  config: AuthConfig,
  params: { email: string; otp: string; type: string },
): Promise<void> {
  if (config.resendApiKey) {
    const res = await fetch("https://api.resend.com/emails", {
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

  config.onLocalOtp?.(params.email, params.otp, params.type);
  console.log(`[auth:dev] OTP for ${params.email} (${params.type}): ${params.otp}`);
}

export function createAuth(config: AuthConfig) {
  const socialProviders: Record<string, { clientId: string; clientSecret: string }> = {};
  if (config.apple?.clientId && config.apple.clientSecret) {
    socialProviders.apple = config.apple;
  }
  if (config.google?.clientId && config.google.clientSecret) {
    socialProviders.google = config.google;
  }

  return betterAuth({
    secret: config.secret,
    baseURL: config.baseURL,
    basePath: "/api/auth",
    database: drizzleAdapter(config.db, {
      provider: "pg",
      schema: { user, session, account, verification },
    }),
    trustedOrigins: ["ripe://", "http://localhost:8000", "http://localhost:8081", "exp://"],
    advanced: {
      // Mobile native HTTP clients (iOS NSURLSession / Android OkHttp) omit Origin headers;
      // Ripe authenticates API calls via Bearer tokens rather than browser cookies.
      disableOriginCheck: true,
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

export async function getSessionUser(auth: RipeAuth, headers: Headers): Promise<AuthSessionUser | null> {
  try {
    const result = await auth.api.getSession({ headers });
    if (!result?.user) return null;
    const u = result.user as typeof result.user & { region?: string };
    return {
      id: u.id,
      email: u.email,
      name: u.name,
      region: typeof u.region === "string" && u.region ? u.region : "IN",
      createdAt: u.createdAt instanceof Date ? u.createdAt : new Date(u.createdAt),
    };
  } catch {
    return null;
  }
}
