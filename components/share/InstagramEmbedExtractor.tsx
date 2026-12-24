import { useEffect, useRef } from "react";
import { StyleSheet, View } from "react-native";
import { WebView, type WebViewMessageEvent } from "react-native-webview";
import { IG_EMBED_EXTRACTOR_JS, parseWebViewExtractMessage } from "@/lib/share/instagramEmbedScript";
import {
  isAllowedInstagramWebHost,
  isInstagramLoginWallUrl,
  type InstagramEmbedMedia,
} from "@/shared/share/instagramEmbed";

const EXTRACT_TIMEOUT_MS = 12_000;

/**
 * Offscreen, hardened incognito WebView that loads a public Instagram
 * `/embed/captioned/` page on the user's own IP (no cookies, no login,
 * strict host allowlist). Aborts cleanly on login walls, challenges, or timeout.
 */
export default function InstagramEmbedExtractor({
  embedUrl,
  onResult,
}: {
  embedUrl: string;
  onResult: (media: InstagramEmbedMedia) => void;
}) {
  const doneRef = useRef(false);
  const onResultRef = useRef(onResult);
  onResultRef.current = onResult;

  const finish = (media: InstagramEmbedMedia) => {
    if (doneRef.current) return;
    doneRef.current = true;
    onResultRef.current(media);
  };

  useEffect(() => {
    doneRef.current = false;
    const timer = setTimeout(() => {
      if (doneRef.current) return;
      doneRef.current = true;
      onResultRef.current({ kind: "empty", imageUrls: [] });
    }, EXTRACT_TIMEOUT_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [embedUrl]);

  const handleMessage = (event: WebViewMessageEvent) => {
    finish(parseWebViewExtractMessage(event.nativeEvent.data));
  };

  return (
    <View style={styles.hidden} pointerEvents="none" accessible={false} importantForAccessibility="no-hide-descendants">
      <WebView
        source={{ uri: embedUrl }}
        incognito
        cacheEnabled={false}
        sharedCookiesEnabled={false}
        thirdPartyCookiesEnabled={false}
        javaScriptEnabled
        domStorageEnabled={false}
        javaScriptCanOpenWindowsAutomatically={false}
        mediaPlaybackRequiresUserAction
        mixedContentMode="never"
        injectedJavaScript={IG_EMBED_EXTRACTOR_JS}
        onMessage={handleMessage}
        onShouldStartLoadWithRequest={(req) => {
          if (isInstagramLoginWallUrl(req.url)) {
            finish({ kind: "login_wall", imageUrls: [] });
            return false;
          }
          return isAllowedInstagramWebHost(req.url);
        }}
        onError={() => {
          finish({ kind: "empty", imageUrls: [] });
        }}
        onHttpError={() => {
          finish({ kind: "empty", imageUrls: [] });
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  hidden: {
    position: "absolute",
    width: 1,
    height: 1,
    opacity: 0,
    overflow: "hidden",
    left: -10,
    top: -10,
  },
});
