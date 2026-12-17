import Redis from "ioredis";

export type ValkeyClient = Redis;

export type ValkeyHandle = {
  client: ValkeyClient;
  ping: () => Promise<boolean>;
  close: () => Promise<void>;
};

/**
 * Connects to Valkey/Redis when `valkeyUrl` is provided; returns `null` when
 * omitted (e.g. unit tests or zero-Valkey local runs).
 */
export async function createValkeyClient(valkeyUrl?: string): Promise<ValkeyHandle | null> {
  if (!valkeyUrl) return null;
  const client = new Redis(valkeyUrl, {
    maxRetriesPerRequest: 2,
    enableReadyCheck: true,
    connectTimeout: 5_000,
    retryStrategy: (times) => Math.min(times * 200, 2_000),
  });
  client.on("error", (err) => {
    console.error("[valkey] error:", err.message);
  });
  try {
    await client.ping();
  } catch (err) {
    console.warn("[valkey] initial ping failed, continuing with reconnect:", err instanceof Error ? err.message : err);
  }
  return {
    client,
    async ping() {
      try {
        const res: string = await client.ping();
        return res === "PONG";
      } catch {
        return false;
      }
    },
    async close() {
      try {
        await client.quit();
      } catch {
        client.disconnect();
      }
    },
  };
}
