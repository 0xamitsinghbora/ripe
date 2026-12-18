import { useEffect, useRef } from "react";
import { ActivityIndicator, StyleSheet } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import SafeArea from "@/components/ui/SafeArea";
import { Toast } from "@/components/ui/Toast";
import { completeOAuthCodeExchange } from "@/lib/auth/authClient";
import { firstQueryParam } from "@/lib/auth/authHelpers";
import { readAuthSession } from "@/lib/auth/sessionStore";
import { getProfile } from "@/lib/db/repositories/profileRepository";
import { storage } from "@/lib/storage/mmkv";
import useColors from "@/lib/ui/useColors";

WebBrowser.maybeCompleteAuthSession();

/**
 * Fallback route for `ripe://auth/callback?...` when the OS routes the OAuth
 * redirect straight to Expo Router instead of `WebBrowser.openAuthSessionAsync`.
 */
export default function AuthCallbackScreen() {
  const router = useRouter();
  const { color } = useColors();
  const params = useLocalSearchParams<{
    code?: string | string[];
    linked?: string | string[];
    error?: string | string[];
  }>();
  const code = firstQueryParam(params.code);
  const linked = firstQueryParam(params.linked);
  const error = firstQueryParam(params.error);
  const handledKeyRef = useRef<string | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    const callbackKey = `${error ?? ""}|${linked ?? ""}|${code ?? ""}`;
    if (handledKeyRef.current === callbackKey) return;
    handledKeyRef.current = callbackKey;

    const navigateBackOrHome = (destination: "/app" | "/onboarding", stayInFlowIfPossible: boolean) => {
      if (!mountedRef.current) return;
      if (stayInFlowIfPossible && router.canGoBack()) {
        router.back();
        return;
      }
      router.replace(destination);
    };

    const finish = async () => {
      const initialProfile = getProfile();
      const wasOnboarded = initialProfile.hasCompletedOnboarding;
      const initialDestination: "/app" | "/onboarding" = wasOnboarded ? "/app" : "/onboarding";

      if (error) {
        Toast.show({ text: error, variant: "error" });
        navigateBackOrHome(initialDestination, true);
        return;
      }

      if (linked === "1") {
        Toast.show({ text: "Account linked.", variant: "success" });
        navigateBackOrHome(initialDestination, true);
        return;
      }

      if (code && !readAuthSession(storage)?.token) {
        try {
          const res = await completeOAuthCodeExchange(code, initialProfile.data?.country);
          if (!mountedRef.current) return;
          Toast.show({
            text:
              res.syncResult === "restored"
                ? "Signed in and restored your cloud backup."
                : "Signed in.",
            variant: "success",
          });
          const nextOnboarded =
            res.syncResult === "restored" || getProfile().hasCompletedOnboarding;
          navigateBackOrHome(nextOnboarded ? "/app" : "/onboarding", wasOnboarded);
          return;
        } catch (err) {
          if (mountedRef.current) {
            Toast.show({
              text: err instanceof Error ? err.message : "Could not complete sign-in.",
              variant: "error",
            });
          }
        }
      }

      navigateBackOrHome(initialDestination, true);
    };

    void finish();
  }, [code, error, linked, router]);

  return (
    <SafeArea style={styles.screen}>
      <ActivityIndicator color={color("accent")} />
    </SafeArea>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
});
