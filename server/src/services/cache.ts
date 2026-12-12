import net from "node:net";
import tls from "node:tls";
import { eq, sql } from "drizzle-orm";
import { first, type Db } from "../db/client";
import { lookupCache } from "../db/schema";

/** A small key-value cache backed by Postgres `lookup_cache` and optional Redis hot-tier (ISS-086). */
export type LookupCache = {
  get: <T>(key: string, maxAgeMs: number) => Promise<T | null>;
  set: (key: string, value: unknown, ttlMs?: number) => Promise<void>;
};

export type RedisClient = {
  get: (key: string) => Promise<string | null>;
  set: (key: string, value: string, ttlSeconds: number) => Promise<void>;
  incr: (key: string, windowMs: number) => Promise<number>;
};

/**
 * Zero-dependency RESP2 client supporting `redis://` and `rediss://` URLs with graceful
 * fallback to Postgres when Redis is unconfigured or transiently unreachable (ISS-086).
 */
export function createRedisClient(redisUrl: string): RedisClient {
  const url = new URL(redisUrl);
  const host = url.hostname;
  const port = Number(url.port) || (url.protocol === "rediss:" ? 6380 : 6379);
  const password = url.password ? decodeURIComponent(url.password) : undefined;
  const useTls = url.protocol === "rediss:";

  function runCommand(args: string[]): Promise<string | number | null> {
    return new Promise((resolve, reject) => {
      const socket = useTls ? tls.connect({ host, port }) : net.connect({ host, port });
      socket.setTimeout(1500);
      const encode = (cmd: string[]) =>
        `*${cmd.length}\r\n${cmd.map((a) => `$${Buffer.byteLength(a)}\r\n${a}\r\n`).join("")}`;

      let payload = "";
      if (password) payload += encode(["AUTH", password]);
      payload += encode(args);

      let buf = "";
      const finish = (err: Error | null, res: string | number | null = null) => {
        socket.destroy();
        if (err) reject(err);
        else resolve(res);
      };
      socket.on("connect", () => {
        socket.write(payload);
      });
      socket.on("data", (chunk: Buffer) => {
        buf += chunk.toString("utf8");
        const lines = buf.split("\r\n");
        const targetLine = password ? lines[1] : lines[0];
        if (!targetLine || (password && lines.length < 2)) return;
        const prefix = targetLine[0];
        if (prefix === "-") {
          finish(new Error(targetLine.slice(1)));
          return;
        }
        if (prefix === ":") {
          finish(null, Number(targetLine.slice(1)));
          return;
        }
        if (prefix === "+") {
          finish(null, targetLine.slice(1));
          return;
        }
        if (prefix === "$") {
          const len = Number(targetLine.slice(1));
          if (len === -1) {
            finish(null, null);
            return;
          }
          const bodyIdx = password ? 2 : 1;
          if (lines.length > bodyIdx) {
            finish(null, lines[bodyIdx]);
          }
        }
      });
      socket.on("timeout", () => {
        finish(new Error("Redis timeout"));
      });
      socket.on("error", (err: Error) => {
        finish(err);
      });
    });
  }

  return {
    async get(key) {
      try {
        const res = await runCommand(["GET", key]);
        return typeof res === "string" ? res : null;
      } catch {
        return null;
      }
    },
    async set(key, value, ttlSeconds) {
      try {
        await runCommand(["SET", key, value, "EX", String(Math.max(1, Math.round(ttlSeconds)))]);
      } catch {
        // Non-fatal: Postgres lookup_cache remains durable source of truth.
      }
    },
    async incr(key, windowMs) {
      const count = await runCommand(["INCR", key]);
      if (Number(count) === 1) {
        await runCommand(["PEXPIRE", key, String(Math.max(1, Math.round(windowMs)))]);
      }
      return Number(count);
    },
  };
}

export function createLookupCache(db: Db, options: { redis?: RedisClient } = {}): LookupCache {
  const { redis } = options;
  return {
    async get<T>(key: string, maxAgeMs: number) {
      if (redis) {
        const raw = await redis.get(key);
        if (raw) {
          try {
            const parsed = JSON.parse(raw) as { createdAt: number; value: T };
            if (Date.now() - parsed.createdAt <= maxAgeMs) return parsed.value;
          } catch {
            // Fall through to Postgres.
          }
        }
      }
      const row = first(await db.select().from(lookupCache).where(eq(lookupCache.key, key)).limit(1));
      if (!row) return null;
      if (Date.now() - row.createdAt.getTime() > maxAgeMs) return null;
      const val = row.value as T;
      if (redis) {
        await redis.set(key, JSON.stringify({ createdAt: row.createdAt.getTime(), value: val }), maxAgeMs / 1000);
      }
      return val;
    },
    async set(key, value, ttlMs = 30 * 24 * 60 * 60 * 1000) {
      if (redis) {
        await redis.set(key, JSON.stringify({ createdAt: Date.now(), value }), ttlMs / 1000);
      }
      await db
        .insert(lookupCache)
        .values({ key, value })
        .onConflictDoUpdate({
          target: lookupCache.key,
          set: { value, createdAt: sql`now()` },
        });
    },
  };
}
