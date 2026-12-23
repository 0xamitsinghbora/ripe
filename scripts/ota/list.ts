import {
  isOtaChannel,
  isOtaPlatform,
  trimTrailingSlash,
  type OtaUpdateSummary,
} from "../../shared/ota";

/**
 * Lists published updates on the self-hosted OTA server.
 *
 * Usage:
 *   OTA_PUBLISH_TOKEN=... npm run ota:list
 *   OTA_PUBLISH_TOKEN=... npm run ota:list -- --channel preview --platform android
 */

function getArg(name: string): string | undefined {
  const idx = process.argv.indexOf(name);
  if (idx === -1) return undefined;
  return process.argv[idx + 1];
}

async function main(): Promise<void> {
  const serverUrl = trimTrailingSlash(
    getArg("--server-url") ?? process.env.OTA_SERVER_URL ?? "http://localhost:8000",
  );
  const token = getArg("--token") ?? process.env.OTA_PUBLISH_TOKEN;
  if (!token) {
    throw new Error("OTA publish token is required (set OTA_PUBLISH_TOKEN or pass --token)");
  }

  const query = new URLSearchParams();
  const channel = getArg("--channel");
  if (channel) {
    if (!isOtaChannel(channel)) throw new Error(`Invalid --channel: ${channel}`);
    query.set("channel", channel);
  }
  const platform = getArg("--platform");
  if (platform) {
    if (!isOtaPlatform(platform)) throw new Error(`Invalid --platform: ${platform}`);
    query.set("platform", platform);
  }
  const runtimeVersion = getArg("--runtime-version");
  if (runtimeVersion) query.set("runtimeVersion", runtimeVersion);
  const limit = getArg("--limit");
  if (limit) query.set("limit", limit);

  const qs = query.toString();
  const url = `${serverUrl}/updates/admin/updates${qs ? `?${qs}` : ""}`;
  const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  const text = await res.text();
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}: ${text}`);
  }

  const { updates } = JSON.parse(text) as { updates: OtaUpdateSummary[] };
  if (updates.length === 0) {
    console.log("No OTA updates found.");
    return;
  }

  for (const u of updates) {
    const active = u.isActive ? "[ACTIVE]" : "        ";
    const msg = u.message ? ` — ${u.message}` : "";
    const commit = u.gitCommit ? ` (${u.gitCommit})` : "";
    console.log(
      `${active} ${u.channel.padEnd(11)} ${u.platform.padEnd(7)} ${u.runtimeVersion}  ${u.id}  ${u.createdAt}  assets=${u.assetCount}${commit}${msg}`,
    );
  }
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
