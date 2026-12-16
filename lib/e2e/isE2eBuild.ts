import Constants from "expo-constants";

/**
 * True only in builds made with RIPE_E2E=1 (the CI e2e workflow). Gates
 * test-only routes such as /e2e/seed; store builds never set it.
 */
export function isE2eBuild(): boolean {
  const extra = Constants.expoConfig?.extra as { e2e?: unknown } | undefined;
  return extra?.e2e === true;
}
