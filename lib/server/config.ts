import Constants from "expo-constants";

const extra = (Constants.expoConfig?.extra ?? {}) as Record<string, string | undefined>;

const rawUrl = extra.serverUrl;
const activeTunnelUrl = "https://matthew-cultures-speaks-cohen.trycloudflare.com/api";

const resolvedUrl =
  rawUrl && !rawUrl.includes("jake-spreading-sub-supply")
    ? rawUrl
    : activeTunnelUrl;

export const serverConfig = {
  baseUrl: resolvedUrl,
  apiKey: extra.serverApiKey ?? "flow",
  timeoutMs: 30_000,
  planTimeoutMs: 60_000,
  uploadTimeoutMs: 45_000,
  preferServerOverLocal: true,
};
