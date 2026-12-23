import { Image } from "expo-image";
import { PlayIcon, WifiOffIcon } from "lucide-react-native";
import { useState } from "react";
import { Linking, StyleSheet, View } from "react-native";
import { WebView } from "react-native-webview";
import Button from "@/components/ui/Button";
import PressableScale from "@/components/ui/PressableScale";
import Text from "@/components/ui/Text";
import { continuousCurve, radius, shadowFor, space } from "@/lib/ui/tokens";
import useColorFamily from "@/lib/ui/useColorFamily";
import useColors from "@/lib/ui/useColors";
import { isAllowedYoutubeEmbedUrl, type ExerciseDemo } from "@/lib/workout/exerciseDemos";

type Props = {
  demo: ExerciseDemo;
  name: string;
};

/**
 * Facade-mounted inline YouTube player (`youtube-nocookie.com`).
 * Shows a lightweight poster + Play pill until tapped so opening the sheet
 * never spins up a WebView or autoplays against reduced-motion preferences.
 */
export default function ExerciseVideoPlayer({ demo, name }: Props) {
  const { color, scheme } = useColors();
  const { tint } = useColorFamily("train");
  const [playing, setPlaying] = useState(false);
  const [posterFailed, setPosterFailed] = useState(false);
  const [webFailed, setWebFailed] = useState(false);

  if (!demo.isRipeVideo || !demo.embedUrl) return null;

  if (webFailed) {
    return (
      <View style={[styles.media, styles.fallback, continuousCurve, { backgroundColor: tint }]}>
        <WifiOffIcon size={20} color={color("textSecondary")} />
        <Text variant="callout" weight="600" style={styles.center}>
          Video needs internet — follow the quick setup below
        </Text>
        <Button
          variant="text"
          onPress={() => {
            void Linking.openURL(demo.videoUrl);
          }}
        >
          Open on YouTube
        </Button>
      </View>
    );
  }

  if (playing) {
    return (
      <View style={[styles.media, continuousCurve, { backgroundColor: color("black") }]}>
        <WebView
          source={{ uri: demo.embedUrl }}
          style={styles.webview}
          javaScriptEnabled
          domStorageEnabled
          allowFileAccess={false}
          allowUniversalAccessFromFileURLs={false}
          allowsInlineMediaPlayback
          allowsFullscreenVideo
          mediaPlaybackRequiresUserAction={false}
          originWhitelist={["https://www.youtube-nocookie.com", "https://www.youtube.com"]}
          onShouldStartLoadWithRequest={(req) => {
            if (isAllowedYoutubeEmbedUrl(req.url)) return true;
            if (req.url.startsWith("https://")) void Linking.openURL(req.url);
            return false;
          }}
          onError={() => {
            setWebFailed(true);
          }}
          onHttpError={() => {
            setWebFailed(true);
          }}
        />
      </View>
    );
  }

  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={`Play short form video for ${name}`}
      onPress={() => {
        setPlaying(true);
      }}
      style={[styles.media, continuousCurve, { backgroundColor: tint }]}
    >
      {demo.posterUrl && !posterFailed ? (
        <Image
          source={{ uri: demo.posterUrl }}
          cachePolicy="disk"
          contentFit="cover"
          onError={() => {
            setPosterFailed(true);
          }}
          style={StyleSheet.absoluteFill}
        />
      ) : null}
      <View style={styles.overlay}>
        <View style={[styles.pill, { backgroundColor: color("surface"), boxShadow: shadowFor("card", scheme) }]}>
          <PlayIcon size={14} color={color("text")} />
          <Text variant="caption" weight="700">
            Play short guide
          </Text>
        </View>
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  media: { height: 204, borderRadius: radius.lg, overflow: "hidden" },
  webview: { flex: 1, backgroundColor: "transparent" },
  overlay: { flex: 1, alignItems: "center", justifyContent: "center" },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    borderRadius: radius.full,
  },
  fallback: {
    alignItems: "center",
    justifyContent: "center",
    gap: space.xs,
    paddingHorizontal: space.lg,
  },
  center: { textAlign: "center" },
});
