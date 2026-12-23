import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import {
  isOtaChannel,
  isOtaPlatform,
  isValidRuntimeVersion,
  normalizeFileExtension,
  OTA_CHANNELS,
  trimTrailingSlash,
  type OtaAssetCheckResponse,
  type OtaAssetInput,
  type OtaChannel,
  type OtaPlatform,
  type OtaPublishUpdateRequest,
  type OtaPublishUpdateResponse,
} from "../../shared/ota";

/**
 * Exports an Expo JS bundle + assets via `npx expo export --dump-assetmap`,
 * deduplicates assets by SHA-256 against the self-hosted OTA server, uploads
 * only missing files, and publishes + activates the update on a channel.
 *
 * Usage:
 *   OTA_PUBLISH_TOKEN=... npm run ota:publish -- --channel preview --platform android --message "fix header"
 */

type ExportPlatformMetadata = {
  bundle: string;
  assets: { path: string; ext: string }[];
};

type ExportMetadataJson = {
  version: number;
  bundler: string;
  fileMetadata: Partial<Record<OtaPlatform, ExportPlatformMetadata>>;
};

const MIME_BY_EXT: Record<string, string> = {
  ".hbc": "application/javascript",
  ".js": "application/javascript",
  ".bundle": "application/javascript",
  ".json": "application/json",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
  ".ttf": "font/ttf",
  ".otf": "font/otf",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".mp3": "audio/mpeg",
  ".wav": "audio/wav",
  ".mp4": "video/mp4",
};

function getArg(name: string): string | undefined {
  const idx = process.argv.indexOf(name);
  if (idx === -1) return undefined;
  return process.argv[idx + 1];
}

function sha256Hex(bytes: Buffer): string {
  return createHash("sha256").update(bytes).digest("hex");
}

function mimeForExt(ext: string): string {
  return MIME_BY_EXT[normalizeFileExtension(ext)] ?? "application/octet-stream";
}

function resolveGitCommit(): string | undefined {
  try {
    return execFileSync("git", ["rev-parse", "--short", "HEAD"], { encoding: "utf8" }).trim() || undefined;
  } catch {
    return undefined;
  }
}

function runNpx(args: string[], inheritStdio: boolean): string {
  const options = {
    encoding: "utf8" as const,
    stdio: inheritStdio ? ("inherit" as const) : (["ignore", "pipe", "pipe"] as ["ignore", "pipe", "pipe"]),
  };
  if (process.platform === "win32") {
    return execFileSync("cmd.exe", ["/d", "/s", "/c", "npx", ...args], options);
  }
  return execFileSync("npx", args, options);
}

function resolveExpoClientConfig(): Record<string, unknown> | undefined {
  try {
    const out = runNpx(["expo", "config", "--type", "public", "--json"], false);
    const parsed = JSON.parse(out) as unknown;
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    // Non-fatal: manifest remains valid without extra.expoClient.
  }
  return undefined;
}

function resolveRuntimeVersion(platform: OtaPlatform): string {
  // Prefer Expo's own fingerprint/runtime calculation for exact parity with native builds.
  try {
    const out = runNpx(["expo-updates", "runtimeversion:resolve", "--platform", platform], false).trim();
    const lines = out.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const jsonStart = lines.findIndex((l) => l.startsWith("{"));
    if (jsonStart !== -1) {
      const parsed = JSON.parse(lines.slice(jsonStart).join("\n")) as { runtimeVersion?: unknown };
      if (typeof parsed.runtimeVersion === "string" && isValidRuntimeVersion(parsed.runtimeVersion)) {
        return parsed.runtimeVersion;
      }
    }
    const candidate = lines.at(-1) ?? "";
    if (isValidRuntimeVersion(candidate)) return candidate;
  } catch {
    // Fall back to explicit --runtime-version error below.
  }
  throw new Error(
    `Could not automatically resolve runtimeVersion for ${platform}. Pass --runtime-version <value>.`,
  );
}

async function apiJson<T>(url: string, init: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  const text = await res.text();
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} from ${url}: ${text}`);
  }
  return JSON.parse(text) as T;
}

async function publishForPlatform(params: {
  serverUrl: string;
  token: string;
  channel: OtaChannel;
  platform: OtaPlatform;
  runtimeVersion: string;
  exportDir: string;
  meta: ExportPlatformMetadata;
  message?: string;
  gitCommit?: string;
  expoClient?: Record<string, unknown>;
  activate: boolean;
}): Promise<void> {
  const authHeaders = { Authorization: `Bearer ${params.token}` };
  const bundlePath = path.join(params.exportDir, params.meta.bundle);
  const bundleBytes = readFileSync(bundlePath);
  const bundleSha = sha256Hex(bundleBytes);
  const bundleExt = normalizeFileExtension(path.extname(params.meta.bundle));

  const assetEntries: { sha256: string; bytes: Buffer; contentType: string; fileExtension: string }[] = [];
  const manifestAssets: OtaAssetInput[] = [];
  const seenFiles = new Map<string, { bytes: Buffer; contentType: string; fileExtension: string }>();

  seenFiles.set(bundleSha, {
    bytes: bundleBytes,
    contentType: "application/javascript",
    fileExtension: bundleExt,
  });

  for (const asset of params.meta.assets) {
    const filePath = path.join(params.exportDir, asset.path);
    const bytes = readFileSync(filePath);
    const sha256 = sha256Hex(bytes);
    const fileExtension = normalizeFileExtension(asset.ext || path.extname(asset.path));
    const contentType = mimeForExt(fileExtension);
    manifestAssets.push({ sha256, contentType, fileExtension });
    if (!seenFiles.has(sha256)) {
      seenFiles.set(sha256, { bytes, contentType, fileExtension });
      assetEntries.push({ sha256, bytes, contentType, fileExtension });
    }
  }

  const allHashes = [...seenFiles.keys()];
  const check = await apiJson<OtaAssetCheckResponse>(
    `${params.serverUrl}/updates/admin/assets/check`,
    {
      method: "POST",
      headers: { ...authHeaders, "Content-Type": "application/json" },
      body: JSON.stringify({ platform: params.platform, sha256s: allHashes }),
    },
  );

  const missingSet = new Set(check.missing);
  console.log(
    `[${params.platform}] ${allHashes.length} unique file(s) (${assetEntries.length} static assets), ${missingSet.size} to upload`,
  );

  for (const sha256 of missingSet) {
    const entry = seenFiles.get(sha256);
    if (!entry) continue;
    const uploadUrl = `${params.serverUrl}/updates/admin/assets/${params.platform}/${sha256}`;
    const res = await fetch(uploadUrl, {
      method: "PUT",
      headers: {
        ...authHeaders,
        "Content-Type": entry.contentType,
        ...(entry.fileExtension ? { "x-ota-file-extension": entry.fileExtension } : {}),
      },
      body: new Uint8Array(entry.bytes),
    });
    if (!res.ok) {
      throw new Error(`Upload failed for ${sha256} (HTTP ${res.status}): ${await res.text()}`);
    }
  }

  const payload: OtaPublishUpdateRequest = {
    channel: params.channel,
    platform: params.platform,
    runtimeVersion: params.runtimeVersion,
    launchAsset: {
      sha256: bundleSha,
      contentType: "application/javascript",
      ...(bundleExt ? { fileExtension: bundleExt } : {}),
    },
    assets: manifestAssets,
    ...(params.message ? { message: params.message } : {}),
    ...(params.gitCommit ? { gitCommit: params.gitCommit } : {}),
    ...(params.expoClient ? { expoClient: params.expoClient } : {}),
    activate: params.activate,
  };

  const published = await apiJson<OtaPublishUpdateResponse>(
    `${params.serverUrl}/updates/admin/updates`,
    {
      method: "POST",
      headers: { ...authHeaders, "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    },
  );

  console.log(
    `[${params.platform}] Published update ${published.id} -> channel=${published.channel}, runtimeVersion=${published.runtimeVersion}, active=${published.isActive}`,
  );
}

async function main(): Promise<void> {
  const channelRaw = getArg("--channel") ?? process.env.OTA_CHANNEL ?? "";
  if (!isOtaChannel(channelRaw)) {
    throw new Error(`--channel is required (one of: ${OTA_CHANNELS.join(", ")})`);
  }

  const platformArg = getArg("--platform") ?? "android";
  const platforms: OtaPlatform[] =
    platformArg === "all"
      ? ["android", "ios"]
      : isOtaPlatform(platformArg)
        ? [platformArg]
        : (() => {
            throw new Error(`--platform must be "android", "ios", or "all" (got "${platformArg}")`);
          })();

  const serverUrl = trimTrailingSlash(
    getArg("--server-url") ?? process.env.OTA_SERVER_URL ?? "http://localhost:8000",
  );
  const token = getArg("--token") ?? process.env.OTA_PUBLISH_TOKEN;
  if (!token) {
    throw new Error("OTA publish token is required (set OTA_PUBLISH_TOKEN or pass --token)");
  }

  const exportDir = path.resolve(getArg("--export-dir") ?? ".ota-export");
  const skipExport = process.argv.includes("--skip-export");
  const activate = !process.argv.includes("--no-activate");
  const message = getArg("--message");
  const runtimeVersionOverride = getArg("--runtime-version");
  const gitCommit = resolveGitCommit();
  const expoClient = resolveExpoClientConfig();

  if (!skipExport) {
    const exportPlatform = platforms.length === 2 ? "all" : platforms[0];
    console.log(`Exporting Expo bundle (${exportPlatform}) to ${exportDir}...`);
    runNpx(
      ["expo", "export", "--platform", exportPlatform, "--dump-assetmap", "--output-dir", exportDir],
      true,
    );
  }

  const metadataPath = path.join(exportDir, "metadata.json");
  if (!existsSync(metadataPath)) {
    throw new Error(`Missing ${metadataPath}. Run without --skip-export first.`);
  }
  const metadata = JSON.parse(readFileSync(metadataPath, "utf8")) as ExportMetadataJson;

  for (const platform of platforms) {
    const platformMeta = metadata.fileMetadata[platform];
    if (!platformMeta) {
      throw new Error(`Export metadata is missing platform "${platform}"`);
    }
    const runtimeVersion = runtimeVersionOverride ?? resolveRuntimeVersion(platform);
    await publishForPlatform({
      serverUrl,
      token,
      channel: channelRaw,
      platform,
      runtimeVersion,
      exportDir,
      meta: platformMeta,
      message,
      gitCommit,
      expoClient,
      activate,
    });
  }
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
