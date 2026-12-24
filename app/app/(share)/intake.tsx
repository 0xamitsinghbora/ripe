import { useLocalSearchParams, useRouter } from "expo-router";
import { ChefHatIcon, DumbbellIcon } from "lucide-react-native";
import { useEffect } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import InstagramEmbedExtractor from "@/components/share/InstagramEmbedExtractor";
import Button from "@/components/ui/Button";
import ListSection from "@/components/ui/ListSection";
import { ScreenMain, ScreenMainScrollView } from "@/components/ui/screen/ScreenMain";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import TileRow from "@/components/ui/TileRow";
import Title from "@/components/ui/Title";
import { stashInstagramWatchResult } from "@/lib/share/instagramWatchHandoff";
import { platformLabel, resolveShareInput, routeForShareIntent } from "@/lib/share/shareIntake";
import { useInstagramWatcher } from "@/lib/share/useInstagramWatcher";
import type { ShareIntent } from "@/shared/api";
import { instagramEmbedUrl } from "@/shared/share/instagramEmbed";
import safeGoBack from "@/lib/ui/safeGoBack";
import { space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";

/**
 * Shared intake screen for links sent to Ripe.
 * Instagram Reels/Posts auto-watch (cache first -> server embed / incognito
 * on-device embed -> single-call Gemini classify & extract) and jump straight
 * to the right review screen with zero caption-pasting friction.
 */
export default function ShareIntakeScreen() {
  const router = useRouter();
  const { color } = useColors();
  const params = useLocalSearchParams<{ url?: string; text?: string }>();
  const source = resolveShareInput({ url: params.url, text: params.text });
  const isInstagramMedia = Boolean(source.canonicalUrl && instagramEmbedUrl(source.canonicalUrl));

  const watcher = useInstagramWatcher({
    canonicalUrl: source.canonicalUrl,
    initialCaption: source.bundledText,
    enabled: isInstagramMedia,
  });

  useEffect(() => {
    if (watcher.state.status !== "done") return;
    const result = watcher.state.result;
    stashInstagramWatchResult(result);
    const target = routeForShareIntent(result.kind, {
      canonicalUrl: result.canonicalUrl,
    });
    router.replace(target);
  }, [watcher.state, router]);

  const open = (intent: ShareIntent) => {
    const target = routeForShareIntent(intent, {
      canonicalUrl: source.canonicalUrl,
    });
    router.replace(target);
  };

  const isBusy =
    watcher.state.status === "looking_up" ||
    watcher.state.status === "extracting" ||
    watcher.state.status === "downloading" ||
    watcher.state.status === "watching" ||
    watcher.state.status === "done";

  const statusCopy = (() => {
    switch (watcher.state.status) {
      case "looking_up":
        return "Checking Ripe…";
      case "extracting":
        return "Opening post…";
      case "downloading":
        return "Loading clip…";
      case "watching":
        return "Watching for recipe or workout…";
      case "done":
        return "Opening result…";
      default:
        return "";
    }
  })();

  const noticeCopy = (() => {
    if (watcher.state.status === "neither") return watcher.state.reason;
    if (watcher.state.status === "needs_input") return watcher.state.reason;
    if (watcher.state.status === "error") return watcher.state.message;
    return null;
  })();

  return (
    <ScreenMain testID="screen-share-intake" edges={["bottom"]} style={styles.screen}>
      {watcher.state.status === "extracting" ? (
        <InstagramEmbedExtractor
          embedUrl={watcher.state.embedUrl}
          onResult={(media) => {
            void watcher.handleEmbedResult(media);
          }}
        />
      ) : null}

      <ScreenMainScrollView safeAreaProps={{ edges: ["left", "right"], style: styles.content }}>
        <View style={styles.header}>
          <Title size="question">
            {isBusy ? "Watching Instagram" : isInstagramMedia ? "Couldn't read this post" : "What is this?"}
          </Title>
          <Text variant="subhead" tone="textSecondary">
            {isBusy
              ? statusCopy
              : noticeCopy ??
                (source.canonicalUrl
                  ? `${platformLabel(source.platform)} link ready`
                  : "Share a recipe or workout link with Ripe.")}
          </Text>
        </View>

        {isBusy ? (
          <Surface style={styles.watchingCard}>
            <View style={styles.watchingRow}>
              <ActivityIndicator size="small" color={color("text")} />
              <Text weight="600">{statusCopy}</Text>
            </View>
            <Text variant="caption" tone="textSecondary">
              Clips are analyzed once and deleted right away.
            </Text>
            <Button
              variant="text"
              size="sm"
              onPress={() => {
                watcher.cancel();
                safeGoBack(router, "/app/(tabs)");
              }}
            >
              Cancel
            </Button>
          </Surface>
        ) : isInstagramMedia ? (
          <Surface style={styles.watchingCard}>
            <Button variant="primary" onPress={watcher.retry}>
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
  watchingCard: { gap: space.md, paddingVertical: space.lg, paddingHorizontal: space.lg },
  watchingRow: { flexDirection: "row", alignItems: "center", gap: space.sm },
});
