import { timingSafeEqual } from "node:crypto";
import type { Context, Hono, MiddlewareHandler } from "hono";
import { bodyLimit } from "hono/body-limit";
import { z } from "zod";
import {
  isOtaChannel,
  isOtaPlatform,
  isValidRuntimeVersion,
  isValidSha256Hex,
  OTA_CHANNELS,
  OTA_MAX_ASSET_BYTES,
  OTA_MAX_ASSETS_PER_UPDATE,
  OTA_PLATFORMS,
  OTA_PROTOCOL_VERSION,
  OTA_SFV_VERSION,
  RUNTIME_VERSION_RE,
  SHA256_HEX_RE,
  type OtaAssetCheckResponse,
  type OtaAssetUploadResponse,
  type OtaChannel,
  type OtaPlatform,
  type OtaPublishUpdateResponse,
  type OtaUpdateSummary,
} from "../../../shared/ota";
import { MINUTE_MS } from "../../../shared/math";
import { ApiError, readJson } from "../http";
import { createSharedRateLimiter } from "../rateLimit";
import type { ValkeyClient } from "../services/valkey";
import { buildMultipartMixedResponse } from "../updates/manifest";
import type { OtaUpdateService } from "../updates/service";

const Sha256Schema = z.string().regex(SHA256_HEX_RE, "Must be a lowercase 64-char SHA-256 hex digest");
const ChannelSchema = z.enum(OTA_CHANNELS);
const PlatformSchema = z.enum(OTA_PLATFORMS);
const UuidSchema = z.uuid();

const AssetCheckSchema = z.object({
  platform: PlatformSchema,
  sha256s: z.array(Sha256Schema).max(OTA_MAX_ASSETS_PER_UPDATE),
});

const PublishUpdateSchema = z.object({
  channel: ChannelSchema,
  platform: PlatformSchema,
  runtimeVersion: z.string().regex(RUNTIME_VERSION_RE, "Invalid runtimeVersion"),
  launchAsset: z.object({
    sha256: Sha256Schema,
    contentType: z.string().min(1).max(128),
    fileExtension: z.string().max(16).optional(),
  }),
  assets: z
    .array(
      z.object({
        sha256: Sha256Schema,
        contentType: z.string().min(1).max(128),
        fileExtension: z.string().max(16),
      }),
    )
    .max(OTA_MAX_ASSETS_PER_UPDATE),
  message: z.string().max(280).optional(),
  gitCommit: z.string().max(64).optional(),
  expoClient: z.record(z.string(), z.unknown()).optional(),
  activate: z.boolean().optional(),
});

function bearerMatches(authHeader: string | undefined, expected: string): boolean {
  if (!authHeader?.startsWith("Bearer ")) return false;
  const provided = Buffer.from(authHeader.slice(7).trim(), "utf8");
  const target = Buffer.from(expected, "utf8");
  if (provided.length !== target.length) return false;
  return timingSafeEqual(provided, target);
}

function sendMultipart(
  c: Context,
  partName: "manifest" | "directive",
  bodyBytes: Buffer,
  signatureHeader: string,
): Response {
  const { contentType, body } = buildMultipartMixedResponse({
    partName,
    bodyBytes,
    signatureHeader,
  });
  return new Response(new Uint8Array(body), {
    status: 200,
    headers: {
      "content-type": contentType,
      "expo-protocol-version": OTA_PROTOCOL_VERSION,
      "expo-sfv-version": OTA_SFV_VERSION,
      "cache-control": "private, max-age=0",
    },
  });
}

/**
 * Registers self-hosted Expo Updates Protocol v1 routes under `/updates/*`.
 * Mounted intentionally outside `/v1/*` user-auth and `X-App-Attest` middleware:
 * native `expo-updates` clients authenticate manifests via RSA-SHA256 `expo-signature`.
 */
export function registerUpdatesRoutes(
  app: Hono,
  deps: {
    ota: OtaUpdateService;
    valkey?: ValkeyClient | null;
    requestIp: (c: Context) => string;
  },
): void {
  const { ota, valkey, requestIp } = deps;
  const manifestLimit = createSharedRateLimiter({
    limit: 120,
    windowMs: MINUTE_MS,
    prefix: "ota_manifest",
    valkey,
  });
  const assetLimit = createSharedRateLimiter({
    limit: 240,
    windowMs: MINUTE_MS,
    prefix: "ota_asset",
    valkey,
  });
  const adminLimit = createSharedRateLimiter({
    // Initial publishes can upload 100+ static assets in a single burst; admin
    // routes are already gated by a timing-safe Bearer OTA_PUBLISH_TOKEN.
    limit: 600,
    windowMs: MINUTE_MS,
    prefix: "ota_admin",
    valkey,
  });

  const requirePublishToken: MiddlewareHandler = async (c, next) => {
    await adminLimit(requestIp(c));
    if (!ota.publishToken) {
      return c.json(
        {
          error: {
            code: "internal",
            message: "OTA publishing is disabled (OTA_PUBLISH_TOKEN is not configured)",
          },
        },
        503,
      );
    }
    if (!bearerMatches(c.req.header("authorization"), ota.publishToken)) {
      throw new ApiError("unauthorized", "Invalid or missing OTA publish token");
    }
    await next();
  };

  app.get("/updates/manifest", async (c) => {
    await manifestLimit(requestIp(c));

    const protocolVersion = c.req.header("expo-protocol-version");
    if (protocolVersion !== OTA_PROTOCOL_VERSION) {
      throw new ApiError(
        "bad_request",
        `Unsupported expo-protocol-version (expected "${OTA_PROTOCOL_VERSION}")`,
      );
    }

    const platformRaw = c.req.header("expo-platform") ?? "";
    if (!isOtaPlatform(platformRaw)) {
      throw new ApiError("bad_request", 'expo-platform must be "ios" or "android"');
    }

    const runtimeVersion = c.req.header("expo-runtime-version") ?? "";
    if (!isValidRuntimeVersion(runtimeVersion)) {
      throw new ApiError("bad_request", "Missing or invalid expo-runtime-version");
    }

    const channelRaw =
      c.req.header("expo-channel-name") ?? c.req.query("channel") ?? "";
    if (!isOtaChannel(channelRaw)) {
      throw new ApiError(
        "bad_request",
        `Missing or invalid expo-channel-name (expected one of ${OTA_CHANNELS.join(", ")})`,
      );
    }

    const expectCheck = ota.signer.validateExpectHeader(c.req.header("expo-expect-signature"));
    if (!expectCheck.ok) {
      return c.json({ error: { code: "bad_request", message: expectCheck.message } }, 406);
    }

    const requestOrigin = new URL(c.req.url).origin;
    const active = await ota.resolveActiveManifest({
      channel: channelRaw,
      platform: platformRaw,
      runtimeVersion,
      requestOrigin,
    });

    const currentUpdateId = c.req.header("expo-current-update-id");
    if (!active || (currentUpdateId && currentUpdateId === active.id)) {
      const directive = ota.noUpdateDirective();
      return sendMultipart(c, "directive", directive.bodyBytes, directive.signatureHeader);
    }

    return sendMultipart(c, "manifest", active.manifestBytes, active.signatureHeader);
  });

  app.get("/updates/assets/:platform/:sha256", async (c) => {
    await assetLimit(requestIp(c));
    const platform = c.req.param("platform");
    const sha256 = c.req.param("sha256");
    if (!isOtaPlatform(platform) || !isValidSha256Hex(sha256)) {
      throw new ApiError("bad_request", "Invalid OTA asset identifier");
    }

    const asset = await ota.assetStore.load(platform, sha256);
    if (!asset) {
      throw new ApiError("not_found", "OTA asset not found");
    }

    return new Response(new Uint8Array(asset.bytes), {
      status: 200,
      headers: {
        "content-type": asset.contentType,
        "cache-control": "public, max-age=31536000, immutable",
        etag: `"${sha256}"`,
      },
    });
  });

  app.use("/updates/admin/*", requirePublishToken);

  app.post("/updates/admin/assets/check", bodyLimit({ maxSize: 1024 * 1024 }), async (c) => {
    const body = await readJson(c, AssetCheckSchema);
    const missing = await ota.assetStore.checkMissing(body.platform, body.sha256s);
    return c.json<OtaAssetCheckResponse>({ missing });
  });

  app.put(
    "/updates/admin/assets/:platform/:sha256",
    bodyLimit({
      maxSize: OTA_MAX_ASSET_BYTES,
      onError: (c) =>
        c.json({ error: { code: "bad_request", message: "Asset exceeds 50 MB limit" } }, 413),
    }),
    async (c) => {
      const platform = c.req.param("platform");
      const sha256 = c.req.param("sha256");
      if (!isOtaPlatform(platform) || !isValidSha256Hex(sha256)) {
        throw new ApiError("bad_request", "Invalid OTA asset identifier");
      }

      const raw = Buffer.from(await c.req.arrayBuffer());
      const contentType = c.req.header("content-type") ?? "application/octet-stream";
      const fileExtension = c.req.header("x-ota-file-extension");
      const saved = await ota.assetStore.save({
        platform,
        expectedSha256: sha256,
        bytes: raw,
        contentType,
        fileExtension,
      });
      return c.json<OtaAssetUploadResponse>(saved, saved.alreadyExisted ? 200 : 201);
    },
  );

  app.post("/updates/admin/updates", bodyLimit({ maxSize: 1024 * 1024 }), async (c) => {
    const body = await readJson(c, PublishUpdateSchema);
    const created = await ota.publishUpdate(body);
    return c.json<OtaPublishUpdateResponse>(created, 201);
  });

  app.post("/updates/admin/updates/:id/activate", async (c) => {
    const parsedId = UuidSchema.safeParse(c.req.param("id"));
    if (!parsedId.success) {
      throw new ApiError("bad_request", "Invalid update ID");
    }
    const activated = await ota.activateUpdate(parsedId.data);
    return c.json<OtaPublishUpdateResponse>(activated);
  });

  app.get("/updates/admin/updates", async (c) => {
    const channelRaw = c.req.query("channel");
    const platformRaw = c.req.query("platform");
    const runtimeVersion = c.req.query("runtimeVersion");
    const limitRaw = c.req.query("limit");

    let channel: OtaChannel | undefined;
    if (channelRaw) {
      if (!isOtaChannel(channelRaw)) throw new ApiError("bad_request", "Invalid channel filter");
      channel = channelRaw;
    }

    let platform: OtaPlatform | undefined;
    if (platformRaw) {
      if (!isOtaPlatform(platformRaw)) throw new ApiError("bad_request", "Invalid platform filter");
      platform = platformRaw;
    }

    if (runtimeVersion && !isValidRuntimeVersion(runtimeVersion)) {
      throw new ApiError("bad_request", "Invalid runtimeVersion filter");
    }

    const limit = limitRaw ? Number.parseInt(limitRaw, 10) : undefined;
    if (limitRaw && (!Number.isFinite(limit) || (limit ?? 0) < 1)) {
      throw new ApiError("bad_request", "Invalid limit filter");
    }

    const updates = await ota.listUpdates({ channel, platform, runtimeVersion, limit });
    return c.json<{ updates: OtaUpdateSummary[] }>({ updates });
  });
}
