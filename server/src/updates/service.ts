import { and, desc, eq } from "drizzle-orm";
import {
  normalizeFileExtension,
  trimTrailingSlash,
  type OtaAssetInput,
  type OtaChannel,
  type OtaPlatform,
  type OtaPublishUpdateRequest,
  type OtaPublishUpdateResponse,
  type OtaUpdateSummary,
} from "../../../shared/ota";
import { first, one, type Db } from "../db/client";
import { otaUpdates } from "../db/schema";
import { ApiError } from "../http";
import type { ValkeyClient } from "../services/valkey";
import type { OtaAssetStore } from "./assetStore";
import {
  buildNoUpdateDirectiveBytes,
  buildOtaManifest,
  type OtaUpdateRecord,
} from "./manifest";
import type { OtaSigner } from "./signing";

const ACTIVE_CACHE_TTL_SECONDS = 60;

type CachedActiveEntry = {
  id: string;
  assetBaseKey: string;
  manifestBytesBase64: string;
  signatureHeader: string;
};

function cacheKey(channel: OtaChannel, platform: OtaPlatform, runtimeVersion: string): string {
  return `ota:active:${channel}:${platform}:${runtimeVersion}`;
}

function toRecord(row: typeof otaUpdates.$inferSelect): OtaUpdateRecord {
  return {
    id: row.id,
    channel: row.channel as OtaChannel,
    platform: row.platform as OtaPlatform,
    runtimeVersion: row.runtimeVersion,
    launchAssetSha256: row.launchAssetSha256,
    assets: (row.assets as OtaAssetInput[] | null) ?? [],
    metadata: (row.metadata as OtaUpdateRecord["metadata"]) ?? null,
    isActive: row.isActive,
    createdAt: row.createdAt,
  };
}

export function createOtaUpdateService(deps: {
  db: Db;
  valkey?: ValkeyClient | null;
  assetStore: OtaAssetStore;
  signer: OtaSigner;
  publicAssetBaseUrl?: string;
  publishToken?: string;
}) {
  const { db, valkey, assetStore, signer, publicAssetBaseUrl } = deps;
  const noUpdateBytes = buildNoUpdateDirectiveBytes();
  const noUpdateSignatureHeader = signer.signHeader(noUpdateBytes);

  async function invalidateCache(channel: string, platform: string, runtimeVersion: string): Promise<void> {
    if (!valkey) return;
    try {
      await valkey.del(cacheKey(channel as OtaChannel, platform as OtaPlatform, runtimeVersion));
    } catch {
      // Cache invalidation is best-effort; 60s TTL bounds staleness.
    }
  }

  async function readCache(key: string): Promise<CachedActiveEntry | null> {
    if (!valkey) return null;
    try {
      const raw = await valkey.get(key);
      if (!raw) return null;
      return JSON.parse(raw) as CachedActiveEntry;
    } catch {
      return null;
    }
  }

  async function writeCache(key: string, entry: CachedActiveEntry): Promise<void> {
    if (!valkey) return;
    try {
      await valkey.set(key, JSON.stringify(entry), "EX", ACTIVE_CACHE_TTL_SECONDS);
    } catch {
      // Valkey outages fall back directly to Postgres.
    }
  }

  return {
    assetStore,
    signer,
    publishToken: deps.publishToken,

    noUpdateDirective(): { bodyBytes: Buffer; signatureHeader: string } {
      return { bodyBytes: noUpdateBytes, signatureHeader: noUpdateSignatureHeader };
    },

    async resolveActiveManifest(params: {
      channel: OtaChannel;
      platform: OtaPlatform;
      runtimeVersion: string;
      requestOrigin: string;
    }): Promise<{ id: string; manifestBytes: Buffer; signatureHeader: string } | null> {
      const key = cacheKey(params.channel, params.platform, params.runtimeVersion);
      const assetBaseKey = trimTrailingSlash(publicAssetBaseUrl ?? params.requestOrigin);
      const cached = await readCache(key);
      if (cached?.assetBaseKey === assetBaseKey) {
        return {
          id: cached.id,
          manifestBytes: Buffer.from(cached.manifestBytesBase64, "base64"),
          signatureHeader: cached.signatureHeader,
        };
      }

      const row = first(
        await db
          .select()
          .from(otaUpdates)
          .where(
            and(
              eq(otaUpdates.channel, params.channel),
              eq(otaUpdates.platform, params.platform),
              eq(otaUpdates.runtimeVersion, params.runtimeVersion),
              eq(otaUpdates.isActive, true),
            ),
          )
          .limit(1),
      );
      if (!row) return null;

      const { manifestBytes } = buildOtaManifest({
        record: toRecord(row),
        publicAssetBaseUrl,
        requestOrigin: params.requestOrigin,
      });
      const signatureHeader = signer.signHeader(manifestBytes);

      await writeCache(key, {
        id: row.id,
        assetBaseKey,
        manifestBytesBase64: manifestBytes.toString("base64"),
        signatureHeader,
      });

      return { id: row.id, manifestBytes, signatureHeader };
    },

    async publishUpdate(input: OtaPublishUpdateRequest): Promise<OtaPublishUpdateResponse> {
      const referencedHashes = [input.launchAsset.sha256, ...input.assets.map((a) => a.sha256)];
      await assetStore.assertAllExist(input.platform, referencedHashes);

      const normalizedAssets: OtaAssetInput[] = input.assets.map((a) => ({
        sha256: a.sha256,
        contentType: a.contentType.trim() || "application/octet-stream",
        fileExtension: normalizeFileExtension(a.fileExtension),
      }));

      const metadata: NonNullable<OtaUpdateRecord["metadata"]> = {
        launchAssetContentType: input.launchAsset.contentType.trim() || "application/javascript",
        ...(input.launchAsset.fileExtension
          ? { launchAssetExtension: normalizeFileExtension(input.launchAsset.fileExtension) }
          : {}),
        ...(input.message ? { message: input.message } : {}),
        ...(input.gitCommit ? { gitCommit: input.gitCommit } : {}),
        ...(input.expoClient ? { expoClient: input.expoClient } : {}),
      };

      const shouldActivate = input.activate !== false;
      const inserted = await db.transaction(async (tx) => {
        const created = one(
          await tx
            .insert(otaUpdates)
            .values({
              channel: input.channel,
              platform: input.platform,
              runtimeVersion: input.runtimeVersion,
              launchAssetSha256: input.launchAsset.sha256,
              assets: normalizedAssets,
              metadata,
              isActive: false,
            })
            .returning(),
        );

        if (!shouldActivate) return created;

        await tx
          .update(otaUpdates)
          .set({ isActive: false })
          .where(
            and(
              eq(otaUpdates.channel, input.channel),
              eq(otaUpdates.platform, input.platform),
              eq(otaUpdates.runtimeVersion, input.runtimeVersion),
              eq(otaUpdates.isActive, true),
            ),
          );

        return one(
          await tx
            .update(otaUpdates)
            .set({ isActive: true })
            .where(eq(otaUpdates.id, created.id))
            .returning(),
        );
      });

      if (shouldActivate) {
        await invalidateCache(inserted.channel, inserted.platform, inserted.runtimeVersion);
      }

      return {
        id: inserted.id,
        channel: inserted.channel as OtaChannel,
        platform: inserted.platform as OtaPlatform,
        runtimeVersion: inserted.runtimeVersion,
        isActive: inserted.isActive,
        createdAt: inserted.createdAt.toISOString(),
      };
    },

    async activateUpdate(updateId: string): Promise<OtaPublishUpdateResponse> {
      const target = first(
        await db.select().from(otaUpdates).where(eq(otaUpdates.id, updateId)).limit(1),
      );
      if (!target) throw new ApiError("not_found", "OTA update not found");

      const updated = await db.transaction(async (tx) => {
        await tx
          .update(otaUpdates)
          .set({ isActive: false })
          .where(
            and(
              eq(otaUpdates.channel, target.channel),
              eq(otaUpdates.platform, target.platform),
              eq(otaUpdates.runtimeVersion, target.runtimeVersion),
              eq(otaUpdates.isActive, true),
            ),
          );
        return one(
          await tx
            .update(otaUpdates)
            .set({ isActive: true })
            .where(eq(otaUpdates.id, target.id))
            .returning(),
        );
      });

      await invalidateCache(updated.channel, updated.platform, updated.runtimeVersion);
      return {
        id: updated.id,
        channel: updated.channel as OtaChannel,
        platform: updated.platform as OtaPlatform,
        runtimeVersion: updated.runtimeVersion,
        isActive: updated.isActive,
        createdAt: updated.createdAt.toISOString(),
      };
    },

    async listUpdates(filter: {
      channel?: OtaChannel;
      platform?: OtaPlatform;
      runtimeVersion?: string;
      limit?: number;
    }): Promise<OtaUpdateSummary[]> {
      const conditions = [];
      if (filter.channel) conditions.push(eq(otaUpdates.channel, filter.channel));
      if (filter.platform) conditions.push(eq(otaUpdates.platform, filter.platform));
      if (filter.runtimeVersion) conditions.push(eq(otaUpdates.runtimeVersion, filter.runtimeVersion));

      const limit = Math.min(Math.max(filter.limit ?? 25, 1), 100);
      const rows = await db
        .select()
        .from(otaUpdates)
        .where(conditions.length > 0 ? and(...conditions) : undefined)
        .orderBy(desc(otaUpdates.createdAt))
        .limit(limit);

      return rows.map((row) => {
        const assets = (row.assets as OtaAssetInput[] | null) ?? [];
        const meta = (row.metadata as OtaUpdateRecord["metadata"]) ?? null;
        return {
          id: row.id,
          channel: row.channel as OtaChannel,
          platform: row.platform as OtaPlatform,
          runtimeVersion: row.runtimeVersion,
          isActive: row.isActive,
          assetCount: assets.length,
          message: meta?.message ?? null,
          gitCommit: meta?.gitCommit ?? null,
          createdAt: row.createdAt.toISOString(),
        };
      });
    },
  };
}

export type OtaUpdateService = ReturnType<typeof createOtaUpdateService>;
