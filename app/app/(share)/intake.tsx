import { useLocalSearchParams, useRouter } from "expo-router";
import { ChefHatIcon, DumbbellIcon } from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import Button from "@/components/ui/Button";
import ListSection from "@/components/ui/ListSection";
import { ScreenMain, ScreenMainScrollView } from "@/components/ui/screen/ScreenMain";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import TileRow from "@/components/ui/TileRow";
import Title from "@/components/ui/Title";
import { Toast } from "@/components/ui/Toast";
import { lookupInstagramShare } from "@/lib/api/client";
import { ApiRequestError } from "@/lib/api/errors";
import { isAuthRequiredError } from "@/lib/auth/authHelpers";
import { openAuthSheet } from "@/lib/auth/authModalBus";
import { stashInstagramWatchResult } from "@/lib/share/instagramWatchHandoff";
import {
  enqueueInstagramWatch,
  findReadyJobForUrl,
  updateInstagramWatchJob,
} from "@/lib/share/instagramWatchJobs";
import { platformLabel, resolveShareInput, routeForShareIntent } from "@/lib/share/shareIntake";
import type { ShareIntent } from "@/shared/api";
import { instagramEmbedUrl } from "@/shared/share/instagramEmbed";
import safeGoBack from "@/lib/ui/safeGoBack";
import { space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";

/**
 * Shared intake screen for links sent to Ripe.
 *
 * Instagram Reels/Posts never trap the user on a progress screen:
 * - Cache hits open the Recipe or Workout review screen instantly.
 * - Cache misses hand straight off to `InstagramWatchHost` (background),
 *   show a brief confirmation toast, and dismiss immediately so the user
 *   can keep using Ripe or hop right back to Instagram.
 */
export default function ShareIntakeScreen() {
  const router = useRouter();
  const { color } = useColors();
  const params = useLocalSearchParams<{ url?: string; text?: string }>();
  const source = resolveShareInput({ url: params.url, text: params.text });
  const isInstagramMedia = Boolean(source.canonicalUrl && instagramEmbedUrl(source.canonicalUrl));
  const handledRef = useRef<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [checking, setChecking] = useState(isInstagramMedia);
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    if (!isInstagramMedia || !source.canonicalUrl) return;
    const url = source.canonicalUrl;
    const key = `${url}#${retryKey}`;
    if (handledRef.current === key) return;
    handledRef.current = key;
    setErrorMsg(null);
    setChecking(true);

    // 1. Already watched locally this session -> open immediately!
    const existingReady = findReadyJobForUrl(url);
    if (existingReady?.result) {
      updateInstagramWatchJob(existingReady.id, { announced: true });
      stashInstagramWatchResult(existingReady.result);
      router.replace(routeForShareIntent(existingReady.result.kind, { canonicalUrl: existingReady.result.canonicalUrl }));
      return;
    }

    let cancelled = false;
    const isCancelled = () => cancelled;
    void (async () => {
      try {
        // 2. Fast cache check (~10ms warm / ~450ms cold embed pre-check).
        const res = await lookupInstagramShare({
          url,
          ...(source.bundledText ? { caption: source.bundledText } : {}),
        });
        if (isCancelled()) return;
        if (res.status === "ok") {
          stashInstagramWatchResult(res);
          router.replace(routeForShareIntent(res.kind, { canonicalUrl: res.canonicalUrl }));
          return;
        }
        if (res.status === "neither") {
          setChecking(false);
          setErrorMsg(res.reason);
          return;
        }
        if (res.status === "needs_input") {
          setChecking(false);
          setErrorMsg(res.reason);
          return;
        }
        // 3. Cache miss -> hand straight off to background watcher & dismiss immediately!
        enqueueInstagramWatch({
          url: res.canonicalUrl,
          caption: res.publicCaption ?? source.bundledText,
          directMedia: res.directMedia,
        });
        Toast.show({
          text: "Watching in the background — we'll notify you when ready",
          variant: "success",
        });
        safeGoBack(router, "/app/(tabs)");
      } catch (err) {
        if (isCancelled()) return;
        if (isAuthRequiredError(err)) {
          openAuthSheet({ reason: "Sign in to watch Instagram Reels." });
          setChecking(false);
          setErrorMsg("Sign in to watch Instagram Reels.");
          return;
        }
        // Even on brief lookup hiccup, hand off cleanly or let user retry.
        const msg =
          err instanceof ApiRequestError && err.message
            ? err.message
            : "Couldn't reach Ripe right now. Check your connection and try again.";
        setChecking(false);
        setErrorMsg(msg);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [isInstagramMedia, source.canonicalUrl, source.bundledText, retryKey, router]);

  const open = (intent: ShareIntent) => {
    router.replace(routeForShareIntent(intent, { canonicalUrl: source.canonicalUrl }));
  };

  return (
    <ScreenMain testID="screen-share-intake" edges={["bottom"]} style={styles.screen}>
      <ScreenMainScrollView safeAreaProps={{ edges: ["left", "right"], style: styles.content }}>
        <View style={styles.header}>
          <Title size="question">
            {isInstagramMedia ? (checking ? "Got it" : "Couldn't read this post") : "What is this?"}
          </Title>
          <Text variant="subhead" tone="textSecondary">
            {isInstagramMedia
              ? checking
                ? "Checking if Ripe already has this…"
                : errorMsg ?? "Try sharing the post again."
              : source.canonicalUrl
                ? `${platformLabel(source.platform)} link ready`
                : "Share a recipe or workout link with Ripe."}
          </Text>
        </View>

        {isInstagramMedia ? (
          checking ? (
            <Surface style={styles.card}>
              <View style={styles.row}>
                <ActivityIndicator size="small" color={color("text")} />
                <Text weight="600">Opening…</Text>
              </View>
              <Button
                variant="text"
                size="sm"
                onPress={() => {
                  if (source.canonicalUrl) {
                    enqueueInstagramWatch({ url: source.canonicalUrl, caption: source.bundledText });
                    Toast.show({ text: "Watching in the background", variant: "success" });
                  }
                  safeGoBack(router, "/app/(tabs)");
                }}
              >
                Keep using Ripe
              </Button>
            </Surface>
          ) : (
            <Surface style={styles.card}>
              <Button
                variant="primary"
                onPress={() => {
                  setRetryKey((k) => k + 1);
                }}
              >
                Try again
              </Button>
              <Button
                variant="text"
                size="sm"
                onPress={() => {
                  safeGoBack(router, "/app/(tabs)");
                }}
              >
                Close
              </Button>
            </Surface>
          )
        ) : (
          <ListSection>
            <TileRow
              family="fiber"
              icon={ChefHatIcon}
              title="Save recipe"
              subtitle={
                source.hint === "recipe"
                  ? "Suggested · Check fit & suggest in diet"
                  : "Check fit & suggest in diet"
              }
              onPress={() => {
                open("recipe");
              }}
            />
            <TileRow
              family="train"
              icon={DumbbellIcon}
              title="Check & save workout"
              subtitle={
                source.hint === "workout"
                  ? "Suggested · Spot issues & suggest in Train"
                  : "Spot issues & suggest in Train"
              }
              onPress={() => {
                open("workout");
              }}
            />
          </ListSection>
        )}
      </ScreenMainScrollView>
    </ScreenMain>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, paddingHorizontal: 0 },
  content: { paddingTop: space.sm, gap: space["2xl"] },
  header: { gap: space.xs },
  card: { gap: space.md, paddingVertical: space.lg, paddingHorizontal: space.lg },
  row: { flexDirection: "row", alignItems: "center", gap: space.sm },
});
