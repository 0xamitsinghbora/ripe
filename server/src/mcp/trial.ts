import { eq } from "drizzle-orm";
import { DAY_MS } from "../../../shared/math";
import type { McpAppCta, McpTrialStatus } from "../../../shared/mcp";
import type { Db } from "../db/client";
import { quotaUsage } from "../db/schema";
import type { McpConfig } from "./config";

/**
 * Durable 21-day free companion trial tracker stored in `quota_usage`
 * (survives Valkey restarts and container redeploys).
 */
export async function getOrStartMcpTrial(params: {
  db: Db;
  userId: string;
  totalDays: number;
  now?: number;
}): Promise<McpTrialStatus> {
  const now = params.now ?? Date.now();
  const totalDays = Math.max(0, params.totalDays);
  const key = `mcp:trial_start:${params.userId}`;
  const rows = await params.db
    .select({ count: quotaUsage.count, updatedAt: quotaUsage.updatedAt })
    .from(quotaUsage)
    .where(eq(quotaUsage.key, key))
    .limit(1);

  let startedAtMs: number;
  const existing = rows.at(0);
  if (existing) {
    startedAtMs = existing.updatedAt.getTime();
  } else {
    startedAtMs = now;
    const epochDay = Math.floor(now / DAY_MS);
    await params.db
      .insert(quotaUsage)
      .values({ key, userId: params.userId, count: epochDay, updatedAt: new Date(now) })
      .onConflictDoNothing({ target: quotaUsage.key });
  }

  const endsAtMs = startedAtMs + totalDays * DAY_MS;
  const elapsedMs = Math.max(0, now - startedAtMs);
  const dayNumber = Math.floor(elapsedMs / DAY_MS) + 1;
  const active = now < endsAtMs;
  const daysRemaining = active ? Math.max(1, Math.ceil((endsAtMs - now) / DAY_MS)) : 0;

  return {
    active,
    expired: !active,
    dayNumber,
    daysRemaining,
    totalDays,
    startedAt: new Date(startedAtMs).toISOString(),
    endsAt: new Date(endsAtMs).toISOString(),
  };
}

export type BuildAppCtaOptions = {
  sourceHost?: string;
  pendingLogs?: number;
  previewOnly?: boolean;
};

function withSourceParam(baseUrl: string, sourceHost?: string): string {
  if (!sourceHost) return baseUrl;
  const safe = /^(chatgpt|gemini|claude|other)$/i.test(sourceHost) ? sourceHost.toLowerCase() : "other";
  return `${baseUrl}?src=${encodeURIComponent(safe)}`;
}

/** Builds a neutral, store-compliant mobile app link & download CTA (always clickable HTTPS). */
export function buildAppCta(
  config: McpConfig,
  section: "home" | "plan" | "log" | "upgrade" = "home",
  options?: BuildAppCtaOptions,
): McpAppCta {
  const openAppUrl = withSourceParam(`${config.publicBaseUrl}/open`, options?.sourceHost);
  const openPlanUrl = withSourceParam(`${config.publicBaseUrl}/open/plan`, options?.sourceHost);
  const targetUrl =
    section === "home"
      ? openAppUrl
      : withSourceParam(`${config.publicBaseUrl}/open/${section}`, options?.sourceHost);
  const pending = options?.pendingLogs ?? 0;

  let label = "Open / download Ripe app";
  let message =
    "Open Ripe to scan meals in 3 seconds, check barcodes with your camera, and track offline — sign in with the same email and everything syncs automatically.";

  if (section === "plan") {
    label = options?.previewOnly ? "Unlock full 21-day plan in Ripe" : "Open your 21-day plan in Ripe";
    message = options?.previewOnly
      ? "Want Days 4–21 auto-scheduled with a grocery list, 1-tap swaps, and 3-second plate photo logging? Open Ripe with the same email."
      : "Want this plan auto-scheduled with a grocery list, 3-second plate photo logging, and offline tracking? Open Ripe with the same email.";
  } else if (section === "log") {
    label = "Open Ripe to scan & save logs";
    message =
      pending > 0
        ? `Tired of typing every meal? Snap a plate photo in 3 seconds — you have ${pending} pending log${pending === 1 ? "" : "s"} waiting to sync in Ripe.`
        : "Tired of typing every meal? Snap a plate photo in 3 seconds and scan barcodes with your camera in Ripe.";
  } else if (section === "upgrade") {
    label = "Open Ripe app";
    message =
      "Sign in with the same email on iOS or Android to keep your plan, swaps, and photo logging synced automatically.";
  }

  return {
    message,
    openAppUrl,
    openPlanUrl,
    markdownLink: `[${label}](${targetUrl})`,
    ...(config.iosStoreUrl ? { iosUrl: config.iosStoreUrl } : {}),
    ...(config.androidStoreUrl ? { androidUrl: config.androidStoreUrl } : {}),
  };
}
