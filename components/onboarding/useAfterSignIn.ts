import { useCallback } from "react";
import { useRouter } from "expo-router";
import { Toast } from "@/components/ui/Toast";
import type { SignInResult } from "@/lib/auth/authClient";

/**
 * What signing in means during onboarding: a restored backup brings its own
 * plan, so it goes straight to the app; otherwise onboarding goes on.
 */
export default function useAfterSignIn(onNewAccount?: () => void) {
  const router = useRouter();
  return useCallback(
    (result: SignInResult) => {
      if (result.syncResult === "restored") {
        if (router.canDismiss()) router.dismissAll();
        router.replace("/app");
        return;
      }
      if (onNewAccount) onNewAccount();
      else Toast.show({ text: "Signed in! Finish setup to build your plan.", variant: "success" });
    },
    [router, onNewAccount],
  );
}
