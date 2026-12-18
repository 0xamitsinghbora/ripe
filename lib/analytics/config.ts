import Constants from "expo-constants";
import { isE2eBuild } from "@/lib/e2e/isE2eBuild";

export type PostHogClientConfig = {
  apiKey: string;
  host: string;
};

const DEFAULT_POSTHOG_HOST = "https://us.i.posthog.com";

export function getPostHogConfig(): PostHogClientConfig | null {
  if (isE2eBuild()) return null;
  const extra = Constants.expoConfig?.extra as
    | { posthog?: { apiKey?: string; host?: string } }
    | undefined;
  const apiKey = extra?.posthog?.apiKey?.trim();
  if (!apiKey) return null;
  if (/^https?:\/\//i.test(apiKey)) {
    console.warn("[analytics] EXPO_PUBLIC_POSTHOG_API_KEY looks like a URL instead of a phc_... project key; PostHog disabled.");
    return null;
  }
  const host = extra?.posthog?.host?.trim() || DEFAULT_POSTHOG_HOST;
  return { apiKey, host };
}
