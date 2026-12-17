import { useEffect, useState } from "react";
import type { MeResponse } from "@/shared/api";
import * as api from "../api/client";
import { apiConfig } from "../api/config";
import { clearCachedEntitlement, writeCachedEntitlement } from "../pricing/entitlementStore";
import { identifyPurchasesUser, resetPurchasesUser } from "../pricing/purchases";
import { storage, subscribeToKey } from "../storage/mmkv";
import { syncOnSignIn } from "../sync/cloudSync";
import {
  AUTH_SESSION_KEY,
  clearAuthSession,
  readAuthSession,
  writeAuthSession,
  type AuthUser,
  type StoredAuthSession,
} from "./sessionStore";

async function authPost<T>(path: string, body: unknown, token?: string): Promise<T> {
  const headers: Record<string, string> = {
    Accept: "application/json",
    "Content-Type": "application/json",
    Origin: "ripe://",
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${apiConfig.baseUrl}${path}`, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });
  const data = (await res.json().catch(() => null)) as { message?: string; error?: { message?: string } } | null;
  if (!res.ok) {
    throw new Error(data?.error?.message ?? data?.message ?? `Auth failed (${res.status})`);
  }
  return data as T;
}

export async function sendEmailOtp(email: string): Promise<void> {
  await authPost("/api/auth/email-otp/send-verification-otp", {
    email: email.trim().toLowerCase(),
    type: "sign-in",
  });
}

export async function verifyEmailOtp(
  email: string,
  otp: string,
  region = "IN",
): Promise<{ session: StoredAuthSession; me: MeResponse; syncResult: "restored" | "backed_up" | "skipped" }> {
  const normalizedEmail = email.trim().toLowerCase();
  const data = await authPost<{
    token?: string;
    user?: { id: string; email: string; name?: string; region?: string };
  }>("/api/auth/sign-in/email-otp", {
    email: normalizedEmail,
    otp: otp.trim(),
  });

  if (!data.token || !data.user?.id) {
    throw new Error("Sign-in succeeded without a session token");
  }

  if (region && data.user.region !== region) {
    await authPost("/api/auth/update-user", { region }, data.token).catch(() => undefined);
  }

  const user: AuthUser = {
    id: data.user.id,
    email: data.user.email,
    name: data.user.name ?? (normalizedEmail.split("@")[0] || "User"),
    region: region || data.user.region || "IN",
  };
  const session: StoredAuthSession = { token: data.token, user };
  writeAuthSession(storage, session);

  const syncResult = await syncOnSignIn().catch(() => "skipped" as const);
  const me = await api.getMe();
  writeCachedEntitlement(storage, { entitlement: me.entitlement, quota: me.quota });
  void identifyPurchasesUser(session.user.id);
  return { session, me, syncResult };
}

export async function signOut(): Promise<void> {
  const session = readAuthSession(storage);
  if (session?.token) {
    await authPost("/api/auth/sign-out", {}, session.token).catch(() => undefined);
  }
  clearCachedEntitlement(storage);
  void resetPurchasesUser();
  clearAuthSession(storage);
}

export function useAuthSession() {
  const [session, setSession] = useState<StoredAuthSession | null>(() => readAuthSession(storage));

  useEffect(() => {
    setSession(readAuthSession(storage));
    return subscribeToKey(AUTH_SESSION_KEY, () => {
      setSession(readAuthSession(storage));
    });
  }, []);

  return session;
}
