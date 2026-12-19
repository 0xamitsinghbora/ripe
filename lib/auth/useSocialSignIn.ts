import * as AppleAuthentication from "expo-apple-authentication";
import { useEffect, useState } from "react";
import { Platform } from "react-native";
import { trackEvent } from "@/lib/analytics";
import { ApiRequestError } from "@/lib/api/errors";
import { fetchAuthProviders, signInWithApple, signInWithGoogle, type SignInResult } from "@/lib/auth/authClient";
import type { AuthProvidersResponse } from "@/shared/api";

type Provider = "apple" | "google";

const SIGN_IN: Record<Provider, (region?: string) => Promise<SignInResult | null>> = {
  apple: signInWithApple,
  google: signInWithGoogle,
};

const FAILED: Record<Provider, string> = {
  apple: "Could not sign in with Apple.",
  google: "Could not sign in with Google.",
};

/**
 * Google and Apple sign-in, and which of them this phone and server offer.
 * Looks them up while `active`.
 */
export default function useSocialSignIn({
  active,
  region,
  onSignedIn,
}: {
  active: boolean;
  region?: string;
  onSignedIn: (result: SignInResult) => void;
}) {
  const [providers, setProviders] = useState<AuthProvidersResponse>({ emailOtp: true, apple: false, google: false });
  const [hasNativeApple, setHasNativeApple] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setError(null);
    if (!active) return;
    let current = true;
    void fetchAuthProviders().then((found) => {
      if (current) setProviders(found);
    });
    if (Platform.OS === "ios") {
      void AppleAuthentication.isAvailableAsync()
        .then((available) => {
          if (current) setHasNativeApple(available);
        })
        .catch(() => undefined);
    }
    return () => {
      current = false;
    };
  }, [active]);

  const signIn = async (provider: Provider) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    trackEvent("auth_started", { provider });
    try {
      const result = await SIGN_IN[provider](region);
      // Null: they closed the provider's window.
      if (result) {
        trackEvent("auth_succeeded", {
          provider,
          sync_result: result.syncResult,
          region: result.session.user.region,
        });
        onSignedIn(result);
      }
    } catch (err) {
      trackEvent("auth_failed", { provider, error_code: err instanceof ApiRequestError ? err.code : "unknown" });
      setError(err instanceof Error ? err.message : FAILED[provider]);
    } finally {
      setBusy(false);
    }
  };

  return {
    google: providers.google,
    /** Apple's own button on iOS, or the web sign-in elsewhere. */
    apple: hasNativeApple ? ("native" as const) : providers.apple ? ("web" as const) : undefined,
    busy,
    error,
    clearError: () => {
      setError(null);
    },
    signIn,
  };
}
