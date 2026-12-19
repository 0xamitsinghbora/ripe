import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import { Redirect, useLocalSearchParams, useRouter, type Href } from "expo-router";

import Text from "@/components/ui/Text";
import { applySeed } from "@/lib/e2e/applySeed";
import { isE2eBuild } from "@/lib/e2e/isE2eBuild";
import { parseSeedFixtures, safeSeedTarget } from "@/lib/e2e/seedFixtures";
import { space } from "@/lib/ui/tokens";

/**
 * Test-only: `ripe:///e2e/seed?fixtures=onboarded,meal&to=/app/(home)/calories`
 * writes the fixtures, then opens `to`. Exists only in RIPE_E2E=1 builds.
 */
export default function E2eSeedScreen() {
  const router = useRouter();
  const { fixtures, to } = useLocalSearchParams<{ fixtures?: string; to?: string }>();
  const [error, setError] = useState<string>();
  const enabled = isE2eBuild();

  useEffect(() => {
    if (!enabled) return;
    const run = new AbortController();
    void (async () => {
      try {
        await applySeed(parseSeedFixtures(fixtures));
        if (!run.signal.aborted) router.replace(safeSeedTarget(to) as Href);
      } catch (e) {
        if (!run.signal.aborted) setError(e instanceof Error ? e.message : String(e));
      }
    })();
    return () => {
      run.abort();
    };
  }, [enabled, fixtures, to, router]);

  if (!enabled) return <Redirect href="/" />;

  return (
    <View style={styles.container} testID="e2e-seed">
      <Text variant="body">{error ? `Seed failed: ${error}` : "Seeding…"}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: "center", padding: space["2xl"] },
});
